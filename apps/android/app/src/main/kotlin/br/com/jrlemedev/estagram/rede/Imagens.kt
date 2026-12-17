package br.com.jrlemedev.estagram.rede

import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * Imagens dos posts: pede URLs assinadas (curta duração), baixa, reduz no decode e guarda só **em memória**
 * (nada de imagem em disco: sai quando o app fecha). Falha de qualquer tipo vira null, e a tela mostra um bloco neutro.
 */
class CarregadorImagens(private val api: SupabaseApi, tamanhoCacheBytes: Int = 24 * 1024 * 1024) {
    private val cache = object : LruCache<String, ImageBitmap>(tamanhoCacheBytes) {
        override fun sizeOf(chave: String, valor: ImageBitmap) = valor.width * valor.height * 4
    }

    // Figurinhas ficam em bytes (o WebP animado precisa do arquivo inteiro); só em memória, até 6 MB.
    private val cacheFigurinhas = object : LruCache<String, ByteArray>(6 * 1024 * 1024) {
        override fun sizeOf(chave: String, valor: ByteArray) = valor.size
    }

    // Fotos de perfil: caminho por perfil (lembrado por 60 s, inclusive "sem foto", para uma troca aparecer logo)
    // e o bitmap já reduzido, só em memória. Um pedido por perfil por vez, mesmo com o avatar aparecendo em vários lugares.
    private class CaminhoLembrado(val caminho: String?, val em: Long)
    private val caminhosAvatar = HashMap<String, CaminhoLembrado>()
    private val cacheAvatares = object : LruCache<String, ImageBitmap>(8 * 1024 * 1024) {
        override fun sizeOf(chave: String, valor: ImageBitmap) = valor.width * valor.height * 4
    }
    private val travaAvatar = Mutex()
    private val escopoAvatar = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val emAndamento = HashMap<String, Deferred<ImageBitmap?>>()

    fun limpar() { cache.evictAll(); cacheFigurinhas.evictAll(); cacheAvatares.evictAll(); caminhosAvatar.clear() }

    /** Esquece o que sabe da foto de um perfil (depois de trocar ou remover a própria foto). */
    fun esquecerAvatar(perfilId: String) { synchronized(caminhosAvatar) { caminhosAvatar.remove(perfilId) } }

    /** Foto do perfil, ou null (sem foto, sem permissão, falha de rede): a tela fica com as iniciais. */
    suspend fun avatar(perfilId: String, ladoPx: Int = 240): ImageBitmap? {
        // O trabalho roda num escopo próprio: se quem pediu sair da tela, os outros que esperam o mesmo avatar não são cancelados.
        val trabalho = travaAvatar.withLock {
            emAndamento.getOrPut(perfilId) { escopoAvatar.async { buscarAvatar(perfilId, ladoPx) } }
        }
        try { return trabalho.await() } finally { travaAvatar.withLock { if (emAndamento[perfilId] === trabalho && trabalho.isCompleted) emAndamento.remove(perfilId) } }
    }

    private suspend fun buscarAvatar(perfilId: String, ladoPx: Int): ImageBitmap? {
        val agora = System.currentTimeMillis()
        val lembrado = synchronized(caminhosAvatar) { caminhosAvatar[perfilId] }
        val caminho = if (lembrado != null && agora - lembrado.em < 60_000L) lembrado.caminho else {
            val novo = try { api.caminhoAvatar(perfilId) } catch (e: CancellationException) { throw e } catch (_: Exception) { return null }
            synchronized(caminhosAvatar) { caminhosAvatar[perfilId] = CaminhoLembrado(novo, agora) }
            novo
        } ?: return null
        cacheAvatares.get(caminho)?.let { return it }
        return try {
            decodificar(api.baixarAvatar(caminho), ladoPx)?.also { cacheAvatares.put(caminho, it) }
        } catch (e: CancellationException) { throw e } catch (_: Exception) { null }
    }

    /** Arquivo de uma figurinha (null se falhar ou se tiver sido removida). */
    suspend fun figurinha(caminho: String): ByteArray? {
        cacheFigurinhas.get(caminho)?.let { return it }
        return try { api.baixarFigurinha(caminho).also { cacheFigurinhas.put(caminho, it) } } catch (_: ErroApi) { null }
    }

    /** Uma entrada por caminho pedido, na mesma ordem. */
    suspend fun carregar(caminhos: List<String>, larguraMaxPx: Int): List<ImageBitmap?> {
        val faltam = caminhos.filter { cache.get(it) == null }
        if (faltam.isNotEmpty()) {
            val urls = try { api.urlsAssinadasDePosts(faltam) } catch (_: ErroApi) { emptyMap() }
            coroutineScope {
                urls.map { (caminho, url) ->
                    async {
                        try {
                            val bytes = api.baixarImagem(url)
                            decodificar(bytes, larguraMaxPx)?.let { cache.put(caminho, it) }
                        } catch (_: ErroApi) {
                        }
                    }
                }.awaitAll()
            }
        }
        return caminhos.map { cache.get(it) }
    }

    private suspend fun decodificar(bytes: ByteArray, larguraMaxPx: Int): ImageBitmap? = withContext(Dispatchers.Default) {
        val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, limites)
        val w = limites.outWidth
        val h = limites.outHeight
        // Recusa figura inválida ou absurda (bomba de descompressão): até ~25 megapixels.
        if (w <= 0 || h <= 0 || w.toLong() * h > 25_000_000L) return@withContext null
        var amostra = 1
        while (w / (amostra * 2) >= larguraMaxPx) amostra *= 2
        val opcoes = BitmapFactory.Options().apply { inSampleSize = amostra }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opcoes)?.asImageBitmap()
    }
}
