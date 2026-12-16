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

/** Contas de tamanho, sem Android: testáveis na JVM. */
object GeometriaImagem {
    const val LADO_MAXIMO = 1600
    const val PIXELS_MAXIMOS = 40_000_000L
    const val BYTES_ENTRADA_MAXIMOS = 25L * 1024 * 1024
    const val BYTES_SAIDA_MAXIMOS = 4L * 1024 * 1024 // o balde aceita 5 MB; fica folga

    val FORMATOS = setOf("image/jpeg", "image/png", "image/webp")

    fun aceita(largura: Int, altura: Int, tipo: String?): Boolean =
        tipo in FORMATOS && largura > 0 && altura > 0 && largura.toLong() * altura <= PIXELS_MAXIMOS

    /** Tamanho final: cabe em LADO_MAXIMO x LADO_MAXIMO sem ampliar e sem distorcer. */
    fun reduzir(largura: Int, altura: Int): Pair<Int, Int> {
        val maior = maxOf(largura, altura)
        if (maior <= LADO_MAXIMO) return largura to altura
        val f = LADO_MAXIMO.toDouble() / maior
        return maxOf(1, Math.round(largura * f).toInt()) to maxOf(1, Math.round(altura * f).toInt())
    }

    /** Potência de 2 para decodificar já menor, sem estourar a memória. */
    fun amostragem(largura: Int, altura: Int): Int {
        var n = 1
        while (maxOf(largura, altura) / (n * 2) >= LADO_MAXIMO) n *= 2
        return n
    }
}

/**
 * Lê o conteúdo real (a assinatura, não a extensão), aplica a rotação do EXIF, reduz e recodifica em WebP.
 * Recodificar descarta todos os metadados (EXIF, GPS, miniatura, perfil embutido).
 */
class ProcessadorImagemAndroid(private val contexto: Context) : ProcessadorImagem {
    @Suppress("DEPRECATION")
    override suspend fun preparar(origem: String): ImagemPreparada? = withContext(Dispatchers.Default) {
        val uri = runCatching { Uri.parse(origem) }.getOrNull() ?: return@withContext null
        if (uri.scheme != "content") return@withContext null
        val resolver = contexto.contentResolver
        try {
            val tamanho = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
            if (tamanho > GeometriaImagem.BYTES_ENTRADA_MAXIMOS) return@withContext null

            val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, limites) } ?: return@withContext null
            if (!GeometriaImagem.aceita(limites.outWidth, limites.outHeight, limites.outMimeType)) return@withContext null

            val orientacao = resolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            } ?: ExifInterface.ORIENTATION_NORMAL

            val opcoes = BitmapFactory.Options().apply { inSampleSize = GeometriaImagem.amostragem(limites.outWidth, limites.outHeight) }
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
            val (l, a) = GeometriaImagem.reduzir(girado.width, girado.height)
            val final = if (l == girado.width && a == girado.height) girado else Bitmap.createScaledBitmap(girado, l, a, true)

            var qualidade = 82
            var bytes: ByteArray
            while (true) {
                val saida = ByteArrayOutputStream()
                val formato = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
                if (!final.compress(formato, qualidade, saida)) return@withContext null
                bytes = saida.toByteArray()
                if (bytes.size <= GeometriaImagem.BYTES_SAIDA_MAXIMOS || qualidade <= 40) break
                qualidade -= 14
            }
            if (bytes.size > GeometriaImagem.BYTES_SAIDA_MAXIMOS) return@withContext null
            ImagemPreparada(bytes, final.width, final.height)
        } catch (_: Exception) {
            null
        } catch (_: OutOfMemoryError) {
            null
        }
    }
}
