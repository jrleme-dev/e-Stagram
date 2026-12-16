package br.com.jrlemedev.estagram.audio

import android.content.Context
import android.media.MediaDataSource
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

/** Som da figurinha: grava até 3 s (AAC em m4a, pouco mais de 9 KB) e toca só por ação da pessoa. */
object SomFigurinha {
    const val DURACAO_MS = 3000
    const val BYTES_MAXIMOS = 40_960

    /**
     * Grava exatamente 3 s do microfone (a permissão já foi concedida pela tela). Devolve o arquivo m4a em memória
     * ou null se falhar. O arquivo temporário fica no cache do app e é apagado em seguida.
     */
    suspend fun gravar(contexto: Context): ByteArray? = withContext(Dispatchers.IO) {
        val arquivo = File(contexto.cacheDir, "som-${UUID.randomUUID()}.m4a")
        @Suppress("DEPRECATION")
        val gravador = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(contexto) else MediaRecorder()
        try {
            gravador.setAudioSource(MediaRecorder.AudioSource.MIC)
            gravador.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            gravador.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            gravador.setAudioEncodingBitRate(24_000)
            gravador.setAudioSamplingRate(16_000)
            gravador.setAudioChannels(1)
            gravador.setMaxDuration(DURACAO_MS)
            gravador.setOutputFile(arquivo.absolutePath)
            gravador.prepare()
            gravador.start()
            delay(DURACAO_MS + 150L)
            gravador.stop()
            val bytes = arquivo.readBytes()
            bytes.takeIf { it.size in 16..BYTES_MAXIMOS }
        } catch (_: Exception) {
            null
        } finally {
            runCatching { gravador.release() }
            runCatching { arquivo.delete() }
        }
    }

    private var tocando: MediaPlayer? = null

    /** Toca o som a partir dos bytes (sem arquivo em disco). Um som por vez. */
    fun tocar(bytes: ByteArray) {
        parar()
        val mp = MediaPlayer()
        try {
            mp.setDataSource(object : MediaDataSource() {
                override fun readAt(posicao: Long, buffer: ByteArray, offset: Int, tamanho: Int): Int {
                    if (posicao >= bytes.size) return -1
                    val n = minOf(tamanho.toLong(), bytes.size - posicao).toInt()
                    System.arraycopy(bytes, posicao.toInt(), buffer, offset, n)
                    return n
                }
                override fun getSize() = bytes.size.toLong()
                override fun close() {}
            })
            mp.setOnPreparedListener { it.start() }
            mp.setOnCompletionListener { it.release(); if (tocando === it) tocando = null }
            mp.setOnErrorListener { p, _, _ -> p.release(); if (tocando === p) tocando = null; true }
            tocando = mp
            mp.prepareAsync()
        } catch (_: Exception) {
            mp.release()
            tocando = null
        }
    }

    fun parar() {
        tocando?.let { runCatching { it.stop() }; runCatching { it.release() } }
        tocando = null
    }
}
