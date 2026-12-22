package br.com.jrlemedev.estagram.push

import android.content.Context
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.SupabaseApi

/** Aviso já conferido: o texto vem do servidor, mas só entra na notificação depois destas regras. */
data class AvisoPush(val corpo: String, val caminho: String, val tag: String)

object ValidacaoPush {
    private val CAMINHO = Regex("^/(u/[a-z0-9_.]{3,30}|post/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|instants|mensagens/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|eventos/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$")
    private val TAG = Regex("^[a-z_]{3,20}:[0-9a-fA-F-]{36}$")
    private val CONTROLE = Regex("[\\u0000-\\u001F\\u007F]")
    private val CONVERSA = Regex("^/mensagens/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$")
    private val EVENTO = Regex("^/eventos/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$")
    val UUID_CONVERSA = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    val TOKEN = Regex("^[A-Za-z0-9_:.-]{80,400}$")

    /** Id da conversa se o aviso é de mensagem direta; senão nulo (os outros avisos só abrem o app). */
    fun conversa(caminho: String): String? = CONVERSA.matchEntire(caminho)?.groupValues?.get(1)

    /** Id do evento se o aviso é de um evento (lembrete, cancelamento, mudança); senão nulo. */
    fun evento(caminho: String): String? = EVENTO.matchEntire(caminho)?.groupValues?.get(1)

    /** O título é sempre "e-Stagram" (não vem do servidor); o corpo é só "Fulano fez algo". Qualquer coisa fora do formato é descartada. */
    fun aviso(dados: Map<String, String>): AvisoPush? {
        val corpo = dados["c"]?.replace(CONTROLE, " ")?.trim()?.takeIf { it.isNotEmpty() && it.length <= 140 } ?: return null
        val caminho = dados["u"]?.takeIf { CAMINHO.matches(it) } ?: return null
        val tag = dados["g"]?.takeIf { TAG.matches(it) } ?: return null
        return AvisoPush(corpo, caminho, tag)
    }
}

/** Onde o app guarda a escolha da pessoa neste aparelho (nada de segredo: o token só serve para o servidor enviar avisos). */
interface PushPrefs {
    fun ligado(): Boolean
    fun token(): String?
    fun gravar(ligado: Boolean, token: String?)
}

class PushPrefsSp(contexto: Context) : PushPrefs {
    private val prefs = contexto.getSharedPreferences("push", Context.MODE_PRIVATE)
    override fun ligado(): Boolean = prefs.getBoolean("ligado", false)
    override fun token(): String? = prefs.getString("token", null)
    override fun gravar(ligado: Boolean, token: String?) { prefs.edit().putBoolean("ligado", ligado).putString("token", token).apply() }
}

/** O pedaço do Firebase de que o controlador precisa (separado para poder testar sem o Firebase). */
interface ProvedorToken {
    /** Nulo se o Firebase não está configurado neste build ou a obtenção falhou. */
    suspend fun obter(): String?
    suspend fun apagar()
    fun autoInicializar(ligar: Boolean)
    val disponivel: Boolean
}

/**
 * Liga e desliga o push neste aparelho. Só pede token ao Google depois que a pessoa liga; ao desligar ou sair da conta,
 * o servidor esquece o token e o Google também.
 */
class ControladorPush(private val api: SupabaseApi, private val prefs: PushPrefs, private val provedor: ProvedorToken) {
    val disponivel: Boolean get() = provedor.disponivel
    fun ligado(): Boolean = prefs.ligado()

    /** Devolve true se ficou ligado. Falha de rede ou do Firebase deixa desligado e a tela mostra o aviso. */
    suspend fun ligar(): Boolean {
        if (!provedor.disponivel) return false
        provedor.autoInicializar(true)
        val token = provedor.obter()?.takeIf { ValidacaoPush.TOKEN.matches(it) } ?: run { provedor.autoInicializar(false); return false }
        return try {
            api.pushRegistrar(token)
            prefs.gravar(true, token)
            true
        } catch (e: ErroApi) {
            provedor.autoInicializar(false)
            throw e
        }
    }

    suspend fun desligar() {
        val token = prefs.token()
        prefs.gravar(false, null)
        if (token != null) try { api.pushRemover(token) } catch (_: ErroApi) { /* sem rede: o servidor limpa o token na próxima falha de envio */ }
        try { provedor.apagar() } catch (_: Exception) { }
        provedor.autoInicializar(false)
    }

    /** Ao entrar na conta: se esta pessoa deixou ligado, garante que o token atual está registrado para ela. */
    suspend fun sincronizar() {
        if (!prefs.ligado() || !provedor.disponivel) return
        val token = provedor.obter()?.takeIf { ValidacaoPush.TOKEN.matches(it) } ?: return
        try { api.pushRegistrar(token); prefs.gravar(true, token) } catch (_: ErroApi) { }
    }

    /** O Google trocou o token do aparelho. */
    suspend fun novoToken(token: String) {
        if (!prefs.ligado() || !ValidacaoPush.TOKEN.matches(token)) return
        try { api.pushRegistrar(token); prefs.gravar(true, token) } catch (_: ErroApi) { }
    }
}
