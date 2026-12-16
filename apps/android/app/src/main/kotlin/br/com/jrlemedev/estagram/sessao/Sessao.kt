package br.com.jrlemedev.estagram.sessao

import kotlinx.serialization.Serializable

/** Tokens da conta. Só o armazém cifrado grava isto em disco; nunca vai para log nem para tela. */
@Serializable
data class Sessao(
    val acesso: String,
    val renovacao: String,
    /** Instante (segundos desde 1970) em que o token de acesso expira. */
    val expiraEmS: Long,
    val usuarioId: String,
) {
    // Sem toString com tokens: protege contra vazamento acidental em log.
    override fun toString() = "Sessao(usuarioId=$usuarioId)"
}

interface ArmazemSessao {
    fun ler(): Sessao?
    fun gravar(sessao: Sessao)
    fun limpar()
}

/** Armazém em memória, para testes. */
class ArmazemEmMemoria : ArmazemSessao {
    private var atual: Sessao? = null
    override fun ler() = atual
    override fun gravar(sessao: Sessao) { atual = sessao }
    override fun limpar() { atual = null }
}
