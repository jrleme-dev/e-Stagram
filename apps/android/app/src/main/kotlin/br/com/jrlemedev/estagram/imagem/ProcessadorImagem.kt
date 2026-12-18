package br.com.jrlemedev.estagram.imagem

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/** Prepara uma imagem escolhida para publicar. Devolve null se não for uma imagem aceita. */
interface ProcessadorImagem {
    suspend fun preparar(origem: String): ImagemPreparada?
}

/** Como preparar a imagem: lado máximo, formato de saída e teto de bytes. */
data class PerfilImagem(val ladoMaximo: Int, val jpeg: Boolean, val bytesMaximos: Long, val qualidadeInicial: Int, val qualidadeMinima: Int) {
    companion object {
        /** Posts: até 1600 px, WebP, até 4 MB (o balde aceita 5). */
        val POST = PerfilImagem(1600, jpeg = false, bytesMaximos = 4L * 1024 * 1024, qualidadeInicial = 82, qualidadeMinima = 40)
        /** Instants: até 1280 px, JPEG, até 1 MB (o balde aceita 1 MiB; fica folga). */
        /** Foto de perfil: até 512 px, WebP, até 150 KB (o balde aceita 200 KB). */
        /** Figurinha estática: até 512 px, WebP com transparência, até 100 KB (limite do banco). */
        val FIGURINHA = PerfilImagem(512, jpeg = false, bytesMaximos = 100_000L, qualidadeInicial = 85, qualidadeMinima = 25)
        val AVATAR = PerfilImagem(512, jpeg = false, bytesMaximos = 150_000L, qualidadeInicial = 85, qualidadeMinima = 30)
        val INSTANT = PerfilImagem(1280, jpeg = true, bytesMaximos = 1_000_000L, qualidadeInicial = 85, qualidadeMinima = 45)
    }
}

/** Contas de tamanho, sem Android: testáveis na JVM. */
object GeometriaImagem {
    const val LADO_MAXIMO = 1600
    const val PIXELS_MAXIMOS = 40_000_000L
    const val BYTES_ENTRADA_MAXIMOS = 25L * 1024 * 1024
    const val BYTES_SAIDA_MAXIMOS = 4L * 1024 * 1024 // o balde aceita 5 MB; fica folga

    // A saída é sempre WebP: fotos de galeria em HEIC/HEIF/AVIF também servem, se o aparelho souber decodificar.
    val FORMATOS = setOf("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif")

    fun aceita(largura: Int, altura: Int, tipo: String?): Boolean =
        tipo in FORMATOS && largura > 0 && altura > 0 && largura.toLong() * altura <= PIXELS_MAXIMOS

    /** Tamanho final: cabe em LADO_MAXIMO x LADO_MAXIMO sem ampliar e sem distorcer. */
    fun reduzir(largura: Int, altura: Int, lado: Int = LADO_MAXIMO): Pair<Int, Int> {
        val maior = maxOf(largura, altura)
        if (maior <= lado) return largura to altura
        val f = lado.toDouble() / maior
        return maxOf(1, Math.round(largura * f).toInt()) to maxOf(1, Math.round(altura * f).toInt())
    }

    /** Potência de 2 para decodificar já menor, sem estourar a memória. */
    fun amostragem(largura: Int, altura: Int, lado: Int = LADO_MAXIMO): Int {
        var n = 1
        while (maxOf(largura, altura) / (n * 2) >= lado) n *= 2
        return n
    }
}

/**
 * Lê o conteúdo real (a assinatura, não a extensão), aplica a rotação do EXIF, reduz e recodifica em WebP.
 * Recodificar descarta todos os metadados (EXIF, GPS, miniatura, perfil embutido).
 */
class ProcessadorImagemAndroid(private val contexto: Context, private val perfil: PerfilImagem = PerfilImagem.POST) : ProcessadorImagem {
    @Suppress("DEPRECATION")
    override suspend fun preparar(origem: String): ImagemPreparada? = withContext(Dispatchers.Default) {
        val uri = runCatching { Uri.parse(origem) }.getOrNull() ?: return@withContext null
        if (uri.scheme != "content") return@withContext null
        val resolver = contexto.contentResolver
        try {
            val tamanho = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
            if (tamanho > GeometriaImagem.BYTES_ENTRADA_MAXIMOS) return@withContext null

            val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            // Com inJustDecodeBounds o decodeStream sempre devolve null (só preenche `limites`): o que vale é conseguir abrir o arquivo.
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, limites); true } ?: return@withContext null
            if (!GeometriaImagem.aceita(limites.outWidth, limites.outHeight, limites.outMimeType)) return@withContext null

            val orientacao = resolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            } ?: ExifInterface.ORIENTATION_NORMAL

            val opcoes = BitmapFactory.Options().apply { inSampleSize = GeometriaImagem.amostragem(limites.outWidth, limites.outHeight, perfil.ladoMaximo) }
            val lido = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opcoes) } ?: return@withContext null

            val matriz = Matrix().apply {
                when (orientacao) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> postRotate(90f)
                    ExifInterface.ORIENTATION_ROTATE_180 -> postRotate(180f)
                    ExifInterface.ORIENTATION_ROTATE_270 -> postRotate(270f)
                    ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> postScale(-1f, 1f)
                    ExifInterface.ORIENTATION_FLIP_VERTICAL -> postScale(1f, -1f)
                    ExifInterface.ORIENTATION_TRANSPOSE -> { postRotate(90f); postScale(-1f, 1f) }
                    ExifInterface.ORIENTATION_TRANSVERSE -> { postRotate(270f); postScale(-1f, 1f) }
                }
            }
            val girado = if (matriz.isIdentity) lido else Bitmap.createBitmap(lido, 0, 0, lido.width, lido.height, matriz, true)
            val (l, a) = GeometriaImagem.reduzir(girado.width, girado.height, perfil.ladoMaximo)
            val final = if (l == girado.width && a == girado.height) girado else Bitmap.createScaledBitmap(girado, l, a, true)

            var qualidade = perfil.qualidadeInicial
            var bytes: ByteArray
            while (true) {
                val saida = ByteArrayOutputStream()
                val formato = when {
                    perfil.jpeg -> Bitmap.CompressFormat.JPEG
                    Build.VERSION.SDK_INT >= 30 -> Bitmap.CompressFormat.WEBP_LOSSY
                    else -> Bitmap.CompressFormat.WEBP
                }
                if (!final.compress(formato, qualidade, saida)) return@withContext null
                bytes = saida.toByteArray()
                if (bytes.size <= perfil.bytesMaximos || qualidade <= perfil.qualidadeMinima) break
                qualidade -= 10
            }
            if (bytes.size > perfil.bytesMaximos) return@withContext null
            ImagemPreparada(bytes, final.width, final.height)
        } catch (_: Exception) {
            null
        } catch (_: OutOfMemoryError) {
            null
        }
    }
}
