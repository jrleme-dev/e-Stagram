package br.com.jrlemedev.estagram.festivos

/** Estado visual festivo do ticket 51e (mesmo modelo da web, src/lib/festivos-efeitos.ts). Puro e testável. */
enum class Etapa { UM, DOIS }
enum class TelaPrevia { FEED, LOGIN }
enum class EstadoBotao { ATIVO, DESABILITADO, CARREGANDO, CONFIRMACAO, DESTRUTIVO }

/** [festivo]: id da paleta em vigor (null = padrão); [efeitos]: etapa da decoração (null = sem decoração). */
data class AtributosVisuais(val festivo: String?, val efeitos: Etapa?, val quieto: Boolean)

data class Partes(val cores: Boolean, val filete: Boolean, val enfeite: Boolean, val motivo: Boolean, val faixa: Boolean, val brilho: Boolean)

object EstadoVisual {
    /** Tema efetivo = preferência ligada + data festiva válida; decoração efetiva = tema efetivo + "Efeitos decorativos" ligado. */
    fun atributos(paleta: String?, temaLigado: Boolean, efeitosLigados: Boolean, etapa: Etapa = Etapa.DOIS, quieto: Boolean = false): AtributosVisuais {
        val tema = paleta != null && temaLigado
        return AtributosVisuais(if (tema) paleta else null, if (tema && efeitosLigados) etapa else null, quieto)
    }

    private val SEM_MOTIVO = setOf("trabalhador", "junina")
    private val COM_FAIXA = setOf("natal", "criancas", "junina")

    fun partes(a: AtributosVisuais, tela: TelaPrevia, botao: EstadoBotao): Partes {
        val decor = a.efeitos != null
        val etapa2 = a.efeitos == Etapa.DOIS
        return Partes(
            cores = a.festivo != null, filete = decor,
            // Um enfeite só, na ação prioritária da tela, e apenas com o botão ativo.
            enfeite = decor && botao == EstadoBotao.ATIVO,
            motivo = etapa2 && tela == TelaPrevia.FEED && a.festivo != null && a.festivo !in SEM_MOTIVO,
            faixa = etapa2 && a.festivo != null && a.festivo in COM_FAIXA,
            brilho = etapa2 && !a.quieto,
        )
    }
}
