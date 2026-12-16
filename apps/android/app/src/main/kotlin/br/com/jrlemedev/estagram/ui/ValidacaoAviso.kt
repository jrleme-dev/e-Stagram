package br.com.jrlemedev.estagram.ui

/** Regras do aviso (sugestão ou problema). O banco confere de novo; aqui só poupamos uma ida à rede. */
object ValidacaoAviso {
    const val TITULO_MIN = 3
    const val TITULO_MAX = 100
    const val DESCRICAO_MIN = 10
    const val DESCRICAO_MAX = 2000
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")

    fun titulo(bruto: String) = bruto.replace(Regex("\\s+"), " ").trim()
    private fun pontos(s: String) = s.codePointCount(0, s.length)

    /** Devolve a frase de erro, ou null se está tudo certo. */
    fun erro(titulo: String, descricao: String): String? {
        val t = titulo(titulo)
        val d = descricao.trim()
        return when {
            pontos(t) < TITULO_MIN || pontos(t) > TITULO_MAX -> "O título precisa ter de $TITULO_MIN a $TITULO_MAX caracteres."
            pontos(d) < DESCRICAO_MIN || pontos(d) > DESCRICAO_MAX -> "A descrição precisa ter de $DESCRICAO_MIN a $DESCRICAO_MAX caracteres."
            CONTROLE.containsMatchIn(t) || CONTROLE.containsMatchIn(d) -> "O texto tem caracteres que não são aceitos."
            else -> null
        }
    }

    fun rotuloStatus(status: String) = when (status) {
        "aberto" -> "Aberto"
        "em_analise" -> "Em análise"
        "resolvido" -> "Resolvido"
        "descartado" -> "Descartado"
        else -> "Aberto"
    }
}
