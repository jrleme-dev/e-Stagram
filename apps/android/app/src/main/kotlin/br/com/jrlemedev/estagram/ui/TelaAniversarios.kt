package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.aniversarios.Aniversariante
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.aniversarios.MesAno
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import kotlinx.coroutines.CancellationException
import java.time.LocalDate
import java.time.ZoneId

/**
 * Menu "Aniversariantes do mês" (ticket 69d): resumo estático de hoje, lista com ícone de data, calendário em folha (filtro por dia feito
 * aqui, sobre a lista que o banco já autorizou) e caixa de privacidade. O banco só devolve a própria pessoa e seguidores mútuos; o resumo
 * nunca marca o cartão como visto. A data se edita em Preferências ([aoAbrirPreferencias]).
 */
@Composable
fun TelaAniversarios(aoVoltar: () -> Unit, aoAbrirPerfil: (String) -> Unit, aoAbrirCartao: (String) -> Unit, aoAbrirPreferencias: () -> Unit = {}) {
    val fonte = LocalAniversarios.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    val hoje = remember { LocalDate.now(ZoneId.of("America/Sao_Paulo")) }
    var ano by rememberSaveable { mutableIntStateOf(hoje.year) }
    var mes by rememberSaveable { mutableIntStateOf(hoje.monthValue) }
    var foco by rememberSaveable { mutableIntStateOf(0) }
    var calendarioAberto by rememberSaveable { mutableStateOf(false) }
    var tentativa by remember { mutableIntStateOf(0) }
    var lista by remember { mutableStateOf<List<Aniversariante>?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    BackHandler(onBack = aoVoltar)
    LaunchedEffect(ano, mes, tentativa) {
        lista = null; erro = null
        try { lista = fonte.aniversariantesDoMes(ano, mes) }
        catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDeAniversario(e) }
    }
    val atual = MesAno(ano, mes)
    val ehAtual = ano == hoje.year && mes == hoje.monthValue
    fun irPara(m: MesAno?) { if (m != null) { ano = m.ano; mes = m.mes; foco = 0 } }

    LazyColumn(Modifier.fillMaxSize().background(c.bgCanvas), contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
                    Text("Aniversariantes do mês", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
                }
                Text("Veja quem comemora com você em ${LogicaAniversarios.MESES[mes - 1]}.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
                OutlinedButton(onClick = aoAbrirPreferencias, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Meu aniversário") }
            }
        }
        val itens = lista
        val pessoasHoje = if (ehAtual) itens.orEmpty().filter { it.dia == hoje.dayOfMonth } else emptyList()
        if (pessoasHoje.isNotEmpty() && (foco == 0 || foco == hoje.dayOfMonth)) {
            item(key = "resumo") { ResumoDeHoje(pessoasHoje, hoje, aoAbrirCartao, aoVoltar) }
        }
        item(key = "cab") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (foco != 0) LogicaAniversarios.rotulo(br.com.jrlemedev.estagram.aniversarios.DataAniversario(mes, foco))
                    else LogicaAniversarios.tituloMes(atual).replaceFirstChar { it.uppercase() },
                    style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
                    modifier = Modifier.weight(1f).semantics { heading(); liveRegion = LiveRegionMode.Polite },
                )
                if (foco != 0) TextButton(onClick = { foco = 0 }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Limpar") }
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).border(1.dp, c.borderControl, RoundedCornerShape(EstagramRadius.md.dp)).clip(RoundedCornerShape(EstagramRadius.md.dp))
                        .clickable(role = Role.Button, onClickLabel = "Abrir o calendário") { calendarioAberto = true }
                        .semantics { contentDescription = "Escolher mês e dia" },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Calendario, null, tint = c.textPrimary, modifier = Modifier.size(22.dp)) }
            }
        }
        when {
            erro != null -> item(key = "erro") {
                Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Text(erro!!, color = c.statusError)
                    OutlinedButton(onClick = { tentativa++ }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Tentar de novo") }
                }
            }
            itens == null -> item(key = "carregando") { CircularProgressIndicator(Modifier.size(24.dp).semantics { contentDescription = "Carregando aniversariantes" }, strokeWidth = 2.dp) }
            else -> {
                val visiveis = if (foco != 0) itens.filter { it.dia == foco } else itens
                if (visiveis.isEmpty()) item(key = "vazio") {
                    Column(Modifier.fillMaxWidth().padding(vertical = EstagramSpacing.s4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                        Text("Nenhum aniversário neste mês", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                        Text("A lista inclui você e as pessoas que seguem você de volta e informaram a data.", color = c.textSecondary, textAlign = TextAlign.Center)
                        OutlinedButton(onClick = aoAbrirPreferencias, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Meu aniversário") }
                    }
                } else {
                    visiveis.forEachIndexed { i, p ->
                        item(key = p.perfilId) { LinhaAniversariante(p, mes, repetido = visiveis.getOrNull(i - 1)?.dia == p.dia, aoAbrirPerfil, aoAbrirCartao) }
                    }
                }
            }
        }
        item(key = "privacidade") {
            Column(
                Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s4.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Icon(Icones.Cadeado, null, tint = c.textPrimary, modifier = Modifier.size(20.dp))
                    Text("Sua privacidade", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                }
                Text("Só você e seus seguidores mútuos veem a data.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
                OutlinedButton(onClick = aoAbrirPreferencias, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Adicionar ou editar minha data") }
            }
        }
    }
    if (calendarioAberto) {
        CalendarioAniversarios(
            atual, hoje, dias = lista.orEmpty().map { it.dia }.toSet(), foco = foco,
            aoMudarMes = { irPara(LogicaAniversarios.mesVizinho(atual, it)) },
            aoEscolher = { d -> foco = if (foco == d) 0 else d; calendarioAberto = false },
            aoMesAtual = { irPara(MesAno(hoje.year, hoje.monthValue)) }, aoFechar = { calendarioAberto = false },
        )
    }
}

/** Resumo estático das pessoas visíveis que fazem aniversário hoje: mesma arte do cartão, parada e sem balões animados. Nunca marca o cartão como visto. */
@Composable
private fun ResumoDeHoje(pessoas: List<Aniversariante>, hoje: LocalDate, aoAbrirCartao: (String) -> Unit, aoVerCartoes: () -> Unit) {
    val c = LocalCores.current
    val paleta = paletaFesta()
    val forma = RoundedCornerShape(EstagramRadius.lg.dp)
    val cartoes = pessoas.mapNotNull { it.postId }.distinct()
    val um = pessoas.size == 1
    Box(Modifier.fillMaxWidth().clip(forma).background(c.bgRaised).border(1.dp, paleta.a.copy(alpha = 0.3f), forma)) {
        Canvas(Modifier.matchParentSize().clearAndSetSemantics { }) { desenharArte(TOTAL_PARADO, paleta, c.borderControl, c.bgSurface, comBaloes = true) }
        Column(
            Modifier.fillMaxWidth().padding(start = EstagramSpacing.s4.dp, end = EstagramSpacing.s4.dp, top = 56.dp, bottom = EstagramSpacing.s4.dp + 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            Text("Hoje, ${LogicaAniversarios.rotuloHoje(hoje.monthValue, hoje.dayOfMonth)}", color = paleta.a, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                pessoas.take(6).forEachIndexed { i, p -> RostoComAnel(p.nome, p.perfilId, if (um) 72.dp else 48.dp, paleta.aneis[i % 3]) }
            }
            Text(
                if (um) "Hoje é aniversário de ${pessoas[0].nome}" else "${pessoas.size} aniversariantes hoje",
                style = MaterialTheme.typography.titleMedium, color = c.textPrimary, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
            )
            if (!um) Text(pessoas.joinToString(" · ") { it.nome }, color = c.textSecondary, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
            if (cartoes.size == 1) Button(onClick = { aoAbrirCartao(cartoes[0]) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver cartão") }
            else if (cartoes.size > 1) Button(onClick = aoVerCartoes, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver cartões de hoje") }
        }
    }
}

private const val TOTAL_PARADO = 1_000_000f

@Composable
private fun LinhaAniversariante(p: Aniversariante, mes: Int, repetido: Boolean, aoAbrirPerfil: (String) -> Unit, aoAbrirCartao: (String) -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    Row(
        Modifier.fillMaxWidth().background(if (p.hoje) c.selection else c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        // Ícone de data (decorativo: o dia já vai na leitura da pessoa); dia repetido não repete o ícone.
        Box(Modifier.width(52.dp).heightIn(min = 52.dp).clearAndSetSemantics { }, contentAlignment = Alignment.Center) {
            if (!repetido) Column(
                Modifier.size(52.dp).background(if (p.hoje) c.actionPrimary else c.bgRaised, forma), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                val fg = if (p.hoje) c.actionOnPrimary else c.textPrimary
                Text(p.dia.toString().padStart(2, '0'), color = fg, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                Text(if (p.hoje) "HOJE" else LogicaAniversarios.mesCurto(mes).uppercase(), color = fg, style = MaterialTheme.typography.labelSmall)
            }
        }
        Row(
            Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Abrir o perfil de @${p.usuario}") { aoAbrirPerfil(p.usuario) },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
        ) {
            AvatarIniciais(p.nome, 46.dp, p.perfilId)
            Column(Modifier.weight(1f)) {
                Text(p.nome + if (p.eu) " (você)" else "", color = c.textPrimary, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                Text("@${p.usuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
        }
        if (p.hoje && p.postId != null) TextButton(onClick = { aoAbrirCartao(p.postId) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver cartão") }
        else Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Abrir o perfil de @${p.usuario}") { aoAbrirPerfil(p.usuario) }, contentAlignment = Alignment.Center) {
            Icon(Icones.Seta, null, tint = c.textSecondary, modifier = Modifier.size(20.dp))
        }
    }
}

/** Calendário do mês em folha: só os dias com aniversário são botões (48 dp); hoje preenchido, dia escolhido com contorno. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CalendarioAniversarios(
    mes: MesAno, hoje: LocalDate, dias: Set<Int>, foco: Int, aoMudarMes: (Int) -> Unit, aoEscolher: (Int) -> Unit, aoMesAtual: () -> Unit, aoFechar: () -> Unit,
) {
    val c = LocalCores.current
    val g = LogicaAniversarios.grade(mes)
    val ehAtual = hoje.year == mes.ano && hoje.monthValue == mes.mes
    val celulas: List<Int?> = List(g.vazios) { null } + (1..g.dias).toList()
    ModalBottomSheet(onDismissRequest = aoFechar) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = EstagramSpacing.s4.dp).padding(bottom = EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Escolher mês", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Fechar") }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    LogicaAniversarios.tituloMes(mes).replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.titleSmall, color = c.textPrimary,
                    modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                )
                val ant = LogicaAniversarios.mesVizinho(mes, -1)
                val seg = LogicaAniversarios.mesVizinho(mes, 1)
                Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(enabled = ant != null, role = Role.Button, onClickLabel = "Mês anterior") { aoMudarMes(-1) }, contentAlignment = Alignment.Center) {
                    Icon(Icones.Voltar, null, tint = if (ant != null) c.textSecondary else c.textMuted, modifier = Modifier.size(22.dp))
                }
                Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(enabled = seg != null, role = Role.Button, onClickLabel = "Próximo mês") { aoMudarMes(1) }, contentAlignment = Alignment.Center) {
                    Icon(Icones.Seta, null, tint = if (seg != null) c.textSecondary else c.textMuted, modifier = Modifier.size(22.dp))
                }
            }
            Row(Modifier.fillMaxWidth().clearAndSetSemantics { }) {
                listOf("D", "S", "T", "Q", "Q", "S", "S").forEach { l -> Text(l, Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium, color = c.textMuted) }
            }
            celulas.chunked(7).forEach { semana ->
                Row(Modifier.fillMaxWidth()) {
                    (0 until 7).forEach { i ->
                        Box(Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp), contentAlignment = Alignment.Center) {
                            semana.getOrNull(i)?.let { d -> CelulaDia(d, mes.mes, d in dias, ehAtual && d == hoje.dayOfMonth, foco == d, aoEscolher) }
                        }
                    }
                }
            }
            if (!ehAtual) TextButton(onClick = aoMesAtual, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Mês atual") }
        }
    }
}

@Composable
private fun CelulaDia(dia: Int, mes: Int, temAniversario: Boolean, ehHoje: Boolean, escolhido: Boolean, aoEscolher: (Int) -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    val fundo = if (ehHoje) c.actionPrimary else Color.Transparent
    val texto = if (ehHoje) c.actionOnPrimary else if (temAniversario) c.actionLink else c.textSecondary
    var m = Modifier.size(EstagramBrand.targetDp.dp).clip(forma).background(fundo, forma)
    if (escolhido) m = m.border(2.dp, c.actionLink, forma)
    if (!temAniversario) {
        Box(m.semantics { if (ehHoje) contentDescription = "Hoje, dia $dia, sem aniversários" }, contentAlignment = Alignment.Center) { Text(dia.toString(), color = texto, style = MaterialTheme.typography.bodyMedium) }
        return
    }
    Box(
        m.clickable(role = Role.Button, onClickLabel = if (escolhido) "Limpar o filtro" else "Filtrar a lista por este dia") { aoEscolher(dia) }
            .semantics { contentDescription = "Aniversários de ${LogicaAniversarios.rotuloHoje(mes, dia)}"; selected = escolhido },
        contentAlignment = Alignment.Center,
    ) {
        Text(dia.toString(), color = texto, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
        Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp).size(4.dp).background(texto, CircleShape))
    }
}
