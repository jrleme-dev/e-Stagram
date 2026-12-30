package br.com.jrlemedev.estagram.widget

import android.content.Context
import br.com.jrlemedev.estagram.rede.AbaFeed

/** Configuração de cada widget (id do Android -> escolhas). Nenhum conteúdo de post fica aqui: isso vai cifrado para o CacheLocal. */
interface ArmazemWidget {
    fun ler(id: Int): ConfigWidget?
    fun todos(): Map<Int, ConfigWidget>
    fun gravar(id: Int, config: ConfigWidget)
    fun remover(ids: Collection<Int>)

    /** true = a conta saiu, expirou ou foi recusada pelo servidor; só uma conferência bem-sucedida desfaz. */
    var semAcesso: Boolean
}

class ArmazemWidgetSp(contexto: Context) : ArmazemWidget {
    private val prefs = contexto.applicationContext.getSharedPreferences("widget", Context.MODE_PRIVATE)

    override fun ler(id: Int): ConfigWidget? = decodificar(prefs.getString(PREFIXO + id, null))

    override fun todos(): Map<Int, ConfigWidget> = prefs.all.mapNotNull { (k, v) ->
        val id = k.takeIf { it.startsWith(PREFIXO) }?.removePrefix(PREFIXO)?.toIntOrNull() ?: return@mapNotNull null
        decodificar(v as? String)?.let { id to it }
    }.toMap()

    override fun gravar(id: Int, config: ConfigWidget) { prefs.edit().putString(PREFIXO + id, codificar(config)).commit() }

    override fun remover(ids: Collection<Int>) { prefs.edit().apply { ids.forEach { remove(PREFIXO + it) } }.commit() }

    override var semAcesso: Boolean
        get() = prefs.getBoolean(SEM_ACESSO, false)
        // commit (síncrono): o bloqueio do conteúdo não pode se perder se o processo morrer logo depois.
        set(v) { prefs.edit().putBoolean(SEM_ACESSO, v).commit() }

    companion object {
        private const val PREFIXO = "c_"
        private const val SEM_ACESSO = "sem_acesso"

        fun codificar(c: ConfigWidget) = "${c.usuarioId}|${c.aba.valorApi}|${if (c.ocultar) 1 else 0}"

        /** Valor ilegível vale como "não configurado". */
        fun decodificar(v: String?): ConfigWidget? {
            val p = v?.split("|")?.takeIf { it.size == 3 && it[0].isNotEmpty() && it[2] in listOf("0", "1") } ?: return null
            val aba = AbaFeed.entries.firstOrNull { it.valorApi == p[1] } ?: return null
            return ConfigWidget(p[0], aba, p[2] == "1")
        }
    }
}

/** Em memória, para testes. */
class ArmazemWidgetEmMemoria : ArmazemWidget {
    private val mapa = HashMap<Int, ConfigWidget>()
    override fun ler(id: Int) = mapa[id]
    override fun todos(): Map<Int, ConfigWidget> = mapa.toMap()
    override fun gravar(id: Int, config: ConfigWidget) { mapa[id] = config }
    override fun remover(ids: Collection<Int>) { ids.forEach { mapa.remove(it) } }
    override var semAcesso = false
}
