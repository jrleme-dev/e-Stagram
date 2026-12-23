package br.com.jrlemedev.estagram.festivos

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.time.LocalDate

/** Onde as preferências de tema festivo ficam (SharedPreferences no app; mapa em memória nos testes). Nada aqui é dado pessoal. */
interface ArmazemFestivo {
    fun texto(chave: String): String?
    fun gravar(chave: String, valor: String?)
}

class ArmazemFestivoSp(contexto: Context) : ArmazemFestivo {
    private val prefs = contexto.getSharedPreferences("aparencia", Context.MODE_PRIVATE)
    override fun texto(chave: String): String? = prefs.getString(chave, null)
    override fun gravar(chave: String, valor: String?) { prefs.edit().apply { if (valor == null) remove(chave) else putString(chave, valor) }.apply() }
}

/** Fonte das exceções (banco). Só o JSON cru: quem lê e valida é o [CalendarioFestivo]. */
interface FonteFestivos {
    suspend fun excecoesFestivas(): String
    suspend fun desligarFesta(festa: String, ano: Int, desligar: Boolean)
    suspend fun criarFestaExtra(nome: String, saudacao: String?, paleta: String, inicio: LocalDate, fim: LocalDate)
    suspend fun removerFestaExtra(id: String)
}

/**
 * Estado do tema festivo no app: preferência do aparelho (padrão ligada), dispensas da faixa, exceções guardadas (valem offline)
 * e o tema do dia. A tela de acesso usa só o calendário do código; a área logada soma as exceções da Administração.
 */
@Stable
class ControleFestivo(private val armazem: ArmazemFestivo, private val hoje: () -> LocalDate = { CalendarioFestivo.hojeBrasilia() }, private val agoraMs: () -> Long = { System.currentTimeMillis() }) {
    var ativo by mutableStateOf(armazem.texto(CHAVE_ATIVO) != "0"); private set
    var logado by mutableStateOf(false); private set
    var uid by mutableStateOf(""); private set
    private var dia by mutableStateOf(hoje())
    private var excecoes by mutableStateOf(CalendarioFestivo.lerExcecoes(armazem.texto(CHAVE_EXCECOES)))
    private var dispensas by mutableLongStateOf(0L)

    /** O tema do dia (ignora a preferência: é o que o calendário manda). */
    val festivoDoDia: FestivoDoDia? get() = CalendarioFestivo.festivoDoDia(dia, if (logado) excecoes else Excecoes.NENHUMA)

    /** Prévia local do administrador ("Ver agora"): só neste aparelho, nada é gravado. */
    private var previa by mutableStateOf<FestivoDoDia?>(null)
    fun verPrevia(paleta: String?) {
        previa = paleta?.let { CalendarioFestivo.dataPorId(it) }?.let { FestivoDoDia("previa", it, it.nome, it.saudacao, it.apoio, it.banner, dia, dia) }
    }
    val previaAtiva: String? get() = previa?.paletaId

    /** O tema a aplicar agora: a prévia do admin, ou nada se a pessoa desligou os temas. */
    val festivo: FestivoDoDia? get() = previa ?: if (ativo) festivoDoDia else null

    fun alterarAtivo(v: Boolean) { ativo = v; armazem.gravar(CHAVE_ATIVO, if (v) null else "0"); novaAbertura() }

    /** "Efeitos decorativos" (51e): padrão ligado; a escolha é preservada com o tema desligado. */
    var efeitos by mutableStateOf(armazem.texto(CHAVE_EFEITOS) != "0"); private set
    fun alterarEfeitos(v: Boolean) { efeitos = v; armazem.gravar(CHAVE_EFEITOS, if (v) null else "0"); novaAbertura() }

    /** "Remover animações" do app (51e): padrão desligado; vale para o app todo. */
    var removerAnimacoes by mutableStateOf(armazem.texto(CHAVE_QUIETO) == "1"); private set
    fun alterarRemoverAnimacoes(v: Boolean) { removerAnimacoes = v; armazem.gravar(CHAVE_QUIETO, if (v) "1" else null) }

    /** Atributos visuais derivados (tema efetivo, decoração e movimento), pela mesma regra da web. */
    val visual: AtributosVisuais get() = EstadoVisual.atributos(festivo?.paletaId, true, efeitos, Etapa.DOIS, removerAnimacoes)

    /**
     * O brilho do ornamento roda UMA vez por abertura elegível (2 ciclos de 1.050 ms). [abertura] muda quando a decoração liga,
     * o tema troca ou a prévia pede; recomposição, rolagem e atualizações comuns não mexem nele.
     */
    var abertura by mutableIntStateOf(0); private set
    var aberturaExecutada by mutableIntStateOf(-1)
    fun novaAbertura() { abertura++ }
    fun brilhoPendente(): Boolean = aberturaExecutada != abertura

    fun entrou(perfilId: String) { logado = true; uid = perfilId }
    fun saiu() { logado = false; uid = "" }

    /** Recalcula o dia (chamar à virada e ao voltar ao app). */
    fun recalcular() { val h = hoje(); if (h != dia) { dia = h; novaAbertura() } }

    fun dispensada(f: FestivoDoDia): Boolean { dispensas; return armazem.texto(CalendarioFestivo.chaveDispensa(uid, f)) == "1" }
    fun dispensar(f: FestivoDoDia, valor: Boolean) { armazem.gravar(CalendarioFestivo.chaveDispensa(uid, f), if (valor) "1" else null); dispensas++ }

    /** Já passaram 6 horas (ou nunca buscou)? */
    fun precisaAtualizar(): Boolean = (armazem.texto(CHAVE_QUANDO)?.toLongOrNull() ?: 0L).let { agoraMs() - it >= SEIS_HORAS_MS }

    /** Busca no banco e guarda; qualquer falha mantém o último valor guardado (ou o calendário do código). */
    suspend fun atualizar(fonte: FonteFestivos) {
        val bruto = try { fonte.excecoesFestivas() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { return }
        val lidas = CalendarioFestivo.lerExcecoes(bruto)
        val antes = festivoDoDia?.chave
        excecoes = lidas
        // O tema do dia mudou (data desligada, extra criada ou removida): reabre a decoração, como numa troca de dia.
        if (festivoDoDia?.chave != antes) novaAbertura()
        armazem.gravar(CHAVE_EXCECOES, bruto.take(20_000))
        armazem.gravar(CHAVE_QUANDO, agoraMs().toString())
    }

    companion object {
        const val CHAVE_ATIVO = "festivo_ativo"
        const val CHAVE_EXCECOES = "festivo_excecoes"
        const val CHAVE_QUANDO = "festivo_excecoes_em"
        const val CHAVE_EFEITOS = "festivo_efeitos"
        const val CHAVE_QUIETO = "animacoes_removidas"
        const val SEIS_HORAS_MS = 6L * 60 * 60 * 1000
    }
}
