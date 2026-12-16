package br.com.jrlemedev.estagram.rede

import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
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

    fun limpar() { cache.evictAll(); cacheFigurinhas.evictAll() }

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
