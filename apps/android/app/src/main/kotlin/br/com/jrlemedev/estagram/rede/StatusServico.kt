package br.com.jrlemedev.estagram.rede

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

/**
 * Pergunta ao endereço público de estado se o serviço está em manutenção. Só devolve true quando a resposta é
 * 503 com {"manutencao":true}; qualquer falha de rede ou outra resposta vale "não está em manutenção"
 * (a falha de rede tem a própria tela, "sem conexão").
 */
class StatusServico(private val url: String, private val cliente: OkHttpClient = OkHttpClient()) {
    suspend fun emManutencao(): Boolean = withContext(Dispatchers.IO) {
        try {
            val req = Request.Builder().url(url).get().build()
            cliente.newCall(req).execute().use { r ->
                r.code == 503 && (r.body?.string()?.take(200)?.replace(" ", "")?.contains("\"manutencao\":true") == true)
            }
        } catch (_: Exception) {
            false
        }
    }
}
