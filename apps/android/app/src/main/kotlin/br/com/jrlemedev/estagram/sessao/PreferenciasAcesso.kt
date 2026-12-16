package br.com.jrlemedev.estagram.sessao

import android.content.Context

/**
 * "Lembrar" da tela de entrada. Guarda só o **e-mail** e a escolha da pessoa. A senha nunca é gravada
 * pelo app: quem a guarda, se a pessoa permitir, é o gerenciador de senhas do Android (preenchimento
 * automático do sistema), que é cifrado e protegido pela tela de bloqueio.
 */
interface PreferenciasAcesso {
    /** A caixa "Lembrar" começa marcada na primeira vez. */
    fun lembrarAtivo(): Boolean
    fun emailLembrado(): String?
    fun lembrar(email: String)
    fun esquecer()
}

class PreferenciasAcessoSp(contexto: Context) : PreferenciasAcesso {
    private val prefs = contexto.applicationContext.getSharedPreferences("acesso", Context.MODE_PRIVATE)

    override fun lembrarAtivo() = prefs.getBoolean(ATIVO, true)
    override fun emailLembrado(): String? = prefs.getString(EMAIL, null)?.takeIf { Validacao.email(it) }

    override fun lembrar(email: String) {
        prefs.edit().putBoolean(ATIVO, true).putString(EMAIL, email).apply()
    }

    override fun esquecer() {
        prefs.edit().putBoolean(ATIVO, false).remove(EMAIL).apply()
    }

    private companion object {
        const val ATIVO = "lembrar_ativo"
        const val EMAIL = "email"
    }
}

/** Em memória, para testes. */
class PreferenciasAcessoEmMemoria : PreferenciasAcesso {
    private var ativo = true
    private var email: String? = null
    override fun lembrarAtivo() = ativo
    override fun emailLembrado() = email
    override fun lembrar(email: String) { ativo = true; this.email = email }
    override fun esquecer() { ativo = false; email = null }
}
