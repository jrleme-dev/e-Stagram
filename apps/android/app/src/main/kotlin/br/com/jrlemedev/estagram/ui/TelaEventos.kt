package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.animateFloat
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.eventos.LogicaEventos
import br.com.jrlemedev.estagram.eventos.SituacaoEvento
import br.com.jrlemedev.estagram.eventos.deEvento
import br.com.jrlemedev.estagram.rede.AbaEventos
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.EventoNoFeed
import br.com.jrlemedev.estagram.rede.FonteEventos
import br.com.jrlemedev.estagram.rede.ImagemFeed
import br.com.jrlemedev.estagram.rede.LembreteEvento
import br.com.jrlemedev.estagram.rede.RespostaLembrete
import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import br.com.jrlemedev.estagram.sessao.Mensagens
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AssistChip
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.runtime.produceState
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import br.com.jrlemedev.estagram.eventos.DiaDoMes
import br.com.jrlemedev.estagram.eventos.FiltroEventos
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant

/** Fonte dos eventos (funções evento_* do banco). Nula fora da área de membros. */
val LocalEventos = compositionLocalOf<FonteEventos?> { null }

internal fun mensagemDeEvento(e: Exception): String = if (e is ErroApi) Mensagens.deEvento(e) else Mensagens.GENERICO

// ---------------------------------------------------------------------------
// Peças compartilhadas
// ---------------------------------------------------------------------------

/** Quadradinho com o dia e o mês (no horário de Brasília). Decorativo: a data completa já está no texto ao lado. */
@Composable
internal fun BlocoData(inicio: String) {
    val c = LocalCores.current
    Column(
        Modifier.size(52.dp).background(c.selection, RoundedCornerShape(EstagramRadius.md.dp)).clearAndSetSemantics { },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(LogicaEventos.diaDoMes(inicio), color = c.actionLink, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
        Text(LogicaEventos.mesCurto(inicio), color = c.actionLink, style = MaterialTheme.typography.labelSmall)
    }
}

@Composable
private fun RotuloSituacao(s: SituacaoEvento) {
    val c = LocalCores.current
    val texto = LogicaEventos.rotuloSituacao(s) ?: return
    val cor = when (s) {
        SituacaoEvento.ANDAMENTO -> c.statusSuccess
        SituacaoEvento.CANCELADO -> c.statusError
        else -> c.textSecondary
    }
    Text(texto, color = cor, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
}

@Composable
private fun LinhaIcone(icone: androidx.compose.ui.graphics.vector.ImageVector, texto: String) {
    val c = LocalCores.current
    if (texto.isBlank()) return
    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Icon(icone, null, tint = c.textSecondary, modifier = Modifier.size(18.dp))
        Text(texto, color = c.textSecondary, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
    }
}

/**
 * O evento dentro do cartão do feed: sem autor (o post é só o evento), com capa, data, situação, quando, onde,
 * trecho da descrição e os botões. As reações e os comentários vêm do rodapé do próprio cartão de post.
 */
@Composable
fun CorpoEventoFeed(
    ev: EventoNoFeed, imagens: List<ImagemFeed>, bitmaps: List<ImageBitmap?>, agora: Instant,
    aoAbrir: () -> Unit, aoLembrar: () -> Unit,
) {
    val c = LocalCores.current
    val situacao = LogicaEventos.situacao(ev.estado, ev.inicio, ev.terminaEm, agora)
    Column(Modifier.semantics(mergeDescendants = false) { contentDescription = "Evento: ${ev.titulo}" }, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        if (imagens.isNotEmpty()) GradeImagens(imagens.take(1), bitmaps.take(1))
        Row(Modifier.padding(end = reservaMotivo()), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            BlocoData(ev.inicio)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(ev.titulo, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                RotuloSituacao(situacao)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
            LinhaIcone(Icones.Calendario, LogicaEventos.rotuloQuando(ev.inicio, ev.fim, ev.diaInteiro))
            LinhaIcone(Icones.Local, ev.local)
        }
        ev.trecho?.takeIf { it.isNotBlank() }?.let { Text(it, color = c.textPrimary, maxLines = 4, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium) }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Button(onClick = aoAbrir, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver evento") }
            if (situacao == SituacaoEvento.PROXIMO) {
                val ativo = ev.meuLembrete?.ativo == true
                OutlinedButton(onClick = aoLembrar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                    Icon(Icones.Sino, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (ativo) "Lembrete ativo" else "Lembrar-me")
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Destaque animado do post de evento no feed
// ---------------------------------------------------------------------------

/**
 * Moldura em degradê que gira devagar e brilho que pulsa, só em evento ativo no feed. Com as animações do sistema
 * desligadas (Acessibilidade) fica parada, com a moldura e um brilho fixo. Só cores do tema.
 */
@Composable
fun Modifier.destaqueEvento(ativo: Boolean, forma: androidx.compose.ui.graphics.Shape): Modifier {
    if (!ativo) return this
    val c = LocalCores.current
    val contexto = androidx.compose.ui.platform.LocalContext.current
    val removerAnimacoes = atributosVisuais().quieto
    val parado = remember(removerAnimacoes) { removerAnimacoes || android.provider.Settings.Global.getFloat(contexto.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val transicao = androidx.compose.animation.core.rememberInfiniteTransition(label = "destaque-evento")
    val angulo = if (parado) 0f else transicao.animateFloat(
        0f, 360f,
        androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(7000, easing = androidx.compose.animation.core.LinearEasing)),
        label = "angulo",
    ).value
    val brilho = if (parado) 0.5f else transicao.animateFloat(
        0f, 1f,
        androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(1800, easing = androidx.compose.animation.core.FastOutSlowInEasing), androidx.compose.animation.core.RepeatMode.Reverse),
        label = "brilho",
    ).value
    val cores = listOf(c.accentInfo, c.actionPrimary, c.actionLink, c.accentInfo)
    return this
        .shadow(elevation = (2 + 10 * brilho).dp, shape = forma, ambientColor = c.actionPrimary, spotColor = c.actionPrimary)
        .drawWithContent {
            drawContent()
            val largura = 2.dp.toPx()
            val raio = 16.dp.toPx() // mesmo arredondamento do cartão (EstagramRadius.lg)
            // Só o degradê gira (matriz do shader); o retângulo fica parado.
            val pincel = object : androidx.compose.ui.graphics.ShaderBrush() {
                override fun createShader(size: androidx.compose.ui.geometry.Size): android.graphics.Shader =
                    android.graphics.SweepGradient(size.width / 2, size.height / 2, cores.map { it.toArgb() }.toIntArray(), null).also { sh ->
                        sh.setLocalMatrix(android.graphics.Matrix().apply { setRotate(angulo, size.width / 2, size.height / 2) })
                    }
            }
            drawRoundRect(
                brush = pincel,
                topLeft = androidx.compose.ui.geometry.Offset(largura / 2, largura / 2),
                size = androidx.compose.ui.geometry.Size(size.width - largura, size.height - largura),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(raio, raio),
                style = androidx.compose.ui.graphics.drawscope.Stroke(largura),
            )
        }
}

// ---------------------------------------------------------------------------
// Lembrete (véspera às 17h e/ou 1 hora antes; o banco calcula os horários e confere de novo)
// ---------------------------------------------------------------------------

@Composable
fun DialogoLembrete(
    eventoId: String, diaInteiro: Boolean, instanteVespera: String?, instanteNoDia: String?, atual: LembreteEvento?,
    aoFechar: () -> Unit, aoSalvo: (RespostaLembrete) -> Unit,
) {
    val fonte = LocalEventos.current
    val c = LocalCores.current
    val agora = remember { Instant.now() }
    val dispVespera = LogicaEventos.opcaoDisponivel(instanteVespera, agora)
    val dispNoDia = LogicaEventos.opcaoDisponivel(instanteNoDia, agora)
    var vespera by rememberSaveable { mutableStateOf(atual?.vespera == true && dispVespera) }
    var noDia by rememberSaveable { mutableStateOf(atual?.noDia == true && dispNoDia) }
    var ocupado by remember { mutableStateOf(false) }
    var erro by remember { mutableStateOf<String?>(null) }
    val escopo = rememberCoroutineScope()

    @Composable
    fun Opcao(rotulo: String, quando: String?, marcada: Boolean, habilitada: Boolean, aoMudar: (Boolean) -> Unit) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                .toggleable(value = marcada, enabled = habilitada && !ocupado, role = Role.Checkbox, onValueChange = aoMudar),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(checked = marcada, onCheckedChange = null, enabled = habilitada && !ocupado)
            Column(Modifier.padding(start = EstagramSpacing.s2.dp)) {
                Text(rotulo, color = if (habilitada) c.textPrimary else c.textSecondary)
                val detalhe = if (habilitada) quando?.let { LogicaEventos.rotuloInstante(it) } else "O horário desta opção já passou."
                detalhe?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
            }
        }
    }

    AlertDialog(
        onDismissRequest = { if (!ocupado) aoFechar() },
        title = { Text("Lembrar-me deste evento") },
        text = {
            Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
                Text("Você recebe um aviso no app. Só você vê que ligou o lembrete.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Opcao(LogicaEventos.rotuloVespera(), instanteVespera, vespera, dispVespera) { vespera = it }
                Opcao(LogicaEventos.rotuloNoDia(diaInteiro), instanteNoDia, noDia, dispNoDia) { noDia = it }
                erro?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(
                enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                onClick = {
                    val f = fonte ?: return@TextButton
                    ocupado = true; erro = null
                    escopo.launch {
                        try { aoSalvo(f.lembrarEvento(eventoId, vespera && dispVespera, noDia && dispNoDia)); aoFechar() }
                        catch (e: CancellationException) { throw e }
                        catch (e: Exception) { erro = mensagemDeEvento(e); ocupado = false }
                    }
                },
            ) { Text(if (vespera || noDia) "Salvar" else "Sem lembrete") }
        },
        dismissButton = { TextButton(onClick = aoFechar, enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
    )
}

// ---------------------------------------------------------------------------
// Área de Eventos: lista, detalhe e formulário (a navegação fica aqui dentro)
// ---------------------------------------------------------------------------

/**
 * [idInicial] abre direto o detalhe (vindo do feed, de um aviso ou do push). [aoVerConversa] abre o post do evento
 * (curtidas e comentários). [aoMudou] avisa o feed para recarregar depois de criar, editar, cancelar ou mexer no lembrete.
 */
@Composable
fun TelaEventos(idInicial: String?, ehAdmin: Boolean, aoVoltar: () -> Unit, aoVerConversa: (String) -> Unit, aoMudou: () -> Unit = {}) {
    var detalheId by rememberSaveable { mutableStateOf(idInicial) }
    var formAberto by rememberSaveable { mutableStateOf(false) }
    var editandoId by rememberSaveable { mutableStateOf<String?>(null) }
    var versao by rememberSaveable { mutableIntStateOf(0) }
    val mudou = { versao++; aoMudou() }

    BackHandler {
        when {
            formAberto -> { formAberto = false; editandoId = null }
            detalheId != null -> detalheId = null
            else -> aoVoltar()
        }
    }
    when {
        formAberto -> TelaFormEvento(
            idEditar = editandoId,
            aoVoltar = { formAberto = false; editandoId = null },
            aoSalvo = { id -> formAberto = false; editandoId = null; detalheId = id; mudou() },
        )
        detalheId != null -> TelaDetalheEvento(
            id = detalheId!!, ehAdmin = ehAdmin, aoVoltar = { detalheId = null }, aoVerConversa = aoVerConversa, aoMudou = mudou,
            aoEditar = { editandoId = detalheId; formAberto = true },
            aoRemovido = { detalheId = null; mudou() },
        )
        else -> ListaEventos(versao = versao, aoVoltar = aoVoltar, aoAbrir = { detalheId = it }, aoNovo = { editandoId = null; formAberto = true }, aoLembrete = aoMudou)
    }
}

@Composable
private fun ListaEventos(versao: Int, aoVoltar: () -> Unit, aoAbrir: (String) -> Unit, aoNovo: () -> Unit, aoLembrete: () -> Unit) {
    val fonte = LocalEventos.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    var aba by rememberSaveable { mutableIntStateOf(0) }
    var itens by remember { mutableStateOf<List<ResumoEventoApp>?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    var organizador by remember { mutableStateOf(false) }
    var tentativa by remember { mutableIntStateOf(0) }
    // Busca e dia: só em memória da tela (nada vai ao servidor nem fica guardado); voltam a vazio ao trocar de aba.
    var busca by rememberSaveable { mutableStateOf("") }
    var diaTexto by rememberSaveable { mutableStateOf<String?>(null) }
    var mesTexto by rememberSaveable { mutableStateOf<String?>(null) }
    var calendarioAberto by rememberSaveable { mutableStateOf(false) }
    var lembrando by remember { mutableStateOf<ResumoEventoApp?>(null) }
    LaunchedEffect(Unit) { organizador = try { fonte.souOrganizador() } catch (e: CancellationException) { throw e } catch (_: Exception) { false } }
    LaunchedEffect(aba, versao, tentativa) {
        itens = null; erro = null
        try { itens = fonte.listarEventos(AbaEventos.entries[aba]) }
        catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDeEvento(e) }
    }
    val agora = remember(itens) { Instant.now() }
    val dia = diaTexto?.let { try { LocalDate.parse(it) } catch (_: Exception) { null } }
    fun limparFiltros() { busca = ""; diaTexto = null }

    Column(Modifier.fillMaxSize().background(c.bgCanvas).padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text("Eventos", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
            if (organizador) Button(onClick = aoNovo, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Novo evento") }
        }
        Row(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            AbaEventos.entries.forEachIndexed { i, a ->
                FilterChip(selected = aba == i, onClick = { if (aba != i) { aba = i; limparFiltros() } }, label = { Text(a.rotulo) })
            }
        }
        val lista = itens
        if (lista != null && lista.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = busca, onValueChange = { busca = it.take(FiltroEventos.BUSCA_MAX) }, singleLine = true,
                    placeholder = { Text("Buscar evento ou local") },
                    leadingIcon = { Icon(Icones.Busca, null, modifier = Modifier.size(20.dp)) },
                    trailingIcon = if (busca.isNotEmpty()) {
                        { Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Limpar a busca") { busca = "" }, contentAlignment = Alignment.Center) { Icon(Icones.Fechar, null, modifier = Modifier.size(18.dp)) } }
                    } else null,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    colors = coresCampo(), modifier = Modifier.weight(1f).semantics { contentDescription = "Buscar evento ou local" },
                )
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).border(1.dp, c.borderControl, RoundedCornerShape(EstagramRadius.md.dp)).clip(RoundedCornerShape(EstagramRadius.md.dp))
                        .clickable(role = Role.Button, onClickLabel = "Abrir o calendário") { calendarioAberto = true }
                        .semantics { contentDescription = "Filtrar por dia" },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Calendario, null, tint = c.textPrimary, modifier = Modifier.size(22.dp)) }
            }
            if (dia != null) {
                AssistChip(
                    onClick = { diaTexto = null },
                    label = { Text("${FiltroEventos.diaCurto(dia)} · Limpar filtro") },
                    trailingIcon = { Icon(Icones.Fechar, null, modifier = Modifier.size(16.dp)) },
                    modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { onClick(label = "Limpar o filtro de dia") { diaTexto = null; true } },
                )
            }
        }
        when {
            erro != null -> Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text(erro!!, color = c.statusError)
                OutlinedButton(onClick = { tentativa++ }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Tentar de novo") }
            }
            lista == null -> CircularProgressIndicator(Modifier.size(24.dp).semantics { contentDescription = "Carregando eventos" }, strokeWidth = 2.dp)
            lista.isEmpty() -> Text(if (aba == 0) "Nenhum evento por vir." else "Nenhum evento passado nos últimos 30 dias.", color = c.textSecondary)
            else -> {
                val visiveis = remember(lista, busca, diaTexto) { FiltroEventos.filtrar(lista, busca, dia) }
                val filtrando = busca.isNotBlank() || dia != null
                val destaque = remember(visiveis, agora, aba) { FiltroEventos.destaque(visiveis, agora, aba == 0) }
                val demais = if (destaque != null) visiveis.filter { it.id != destaque.id } else visiveis
                if (filtrando) {
                    Text(
                        if (visiveis.size == 1) "1 evento encontrado." else "${visiveis.size} eventos encontrados.",
                        style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    )
                }
                if (visiveis.isEmpty()) {
                    Column(Modifier.fillMaxWidth().padding(top = EstagramSpacing.s4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                        Text("Nenhum evento encontrado", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                        Text("Consulte outro dia ou altere a busca.", color = c.textSecondary)
                        OutlinedButton(onClick = ::limparFiltros, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Limpar busca e filtro") }
                    }
                } else LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    if (destaque != null) item(key = "destaque") { DestaqueEvento(destaque, agora) { aoAbrir(destaque.id) } }
                    LogicaEventos.agruparPorMes(demais) { it.inicio }.forEach { (mes, linhas) ->
                        item(key = "mes-$mes") {
                            Text(mes, style = MaterialTheme.typography.titleSmall, color = c.textSecondary, modifier = Modifier.padding(top = EstagramSpacing.s2.dp).semantics { heading() })
                        }
                        items(linhas, key = { it.id }) { r -> LinhaEvento(r, agora, aoAbrir = { aoAbrir(r.id) }, aoLembrar = { lembrando = r }) }
                    }
                }
            }
        }
    }

    if (calendarioAberto && itens != null) {
        val lista = itens!!
        val hoje = remember { LocalDate.now(LogicaEventos.FUSO) }
        val mes = mesTexto?.let { try { YearMonth.parse(it) } catch (_: Exception) { null } } ?: FiltroEventos.mesInicial(lista, hoje)
        CalendarioEventos(
            mes = mes, hoje = hoje, diasComEvento = remember(lista) { FiltroEventos.diasComEvento(lista) }, selecionado = dia,
            aoMudarMes = { n -> mesTexto = mes.plusMonths(n.toLong()).toString() },
            aoEscolher = { d -> diaTexto = if (dia == d) null else d.toString(); calendarioAberto = false },
            aoFechar = { calendarioAberto = false },
        )
    }
    lembrando?.let { r ->
        DialogoLembrete(
            eventoId = r.id, diaInteiro = r.diaInteiro, instanteVespera = r.instanteVespera, instanteNoDia = r.instanteNoDia, atual = r.lembrete,
            aoFechar = { lembrando = null },
            aoSalvo = { resp ->
                itens = itens?.map { if (it.id == r.id) it.copy(vespera = resp.vespera, noDia = resp.noDia) else it }
                aoLembrete()
            },
        )
    }
}

/** Calendário do mês numa folha: só os dias com evento da aba são botões; tocar filtra a lista pelo dia de início. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CalendarioEventos(
    mes: YearMonth, hoje: LocalDate, diasComEvento: Set<LocalDate>, selecionado: LocalDate?,
    aoMudarMes: (Int) -> Unit, aoEscolher: (LocalDate) -> Unit, aoFechar: () -> Unit,
) {
    val c = LocalCores.current
    val grade = FiltroEventos.gradeDoMes(mes)
    val celulas: List<DiaDoMes?> = List(grade.vazios) { null } + grade.dias
    ModalBottomSheet(onDismissRequest = aoFechar) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = EstagramSpacing.s4.dp).padding(bottom = EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Filtrar por dia", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Fechar") }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    FiltroEventos.rotuloMes(mes), style = MaterialTheme.typography.titleSmall, color = c.textPrimary,
                    modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                )
                Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Mês anterior") { aoMudarMes(-1) }, contentAlignment = Alignment.Center) {
                    Icon(Icones.Voltar, null, tint = c.textSecondary, modifier = Modifier.size(22.dp))
                }
                Box(Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Próximo mês") { aoMudarMes(1) }, contentAlignment = Alignment.Center) {
                    Icon(Icones.Seta, null, tint = c.textSecondary, modifier = Modifier.size(22.dp))
                }
            }
            Row(Modifier.fillMaxWidth().clearAndSetSemantics { }) {
                listOf("D", "S", "T", "Q", "Q", "S", "S").forEach { l ->
                    Text(l, Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium, color = c.textMuted)
                }
            }
            celulas.chunked(7).forEach { semana ->
                Row(Modifier.fillMaxWidth()) {
                    (0 until 7).forEach { i ->
                        val cel = semana.getOrNull(i)
                        Box(Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp), contentAlignment = Alignment.Center) {
                            if (cel != null) CelulaDia(cel, cel.data in diasComEvento, cel.data == hoje, cel.data == selecionado, aoEscolher)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CelulaDia(d: DiaDoMes, temEvento: Boolean, ehHoje: Boolean, selecionado: Boolean, aoEscolher: (LocalDate) -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    val semana = d.data.dayOfWeek.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.forLanguageTag("pt-BR"))
    var m = Modifier.size(EstagramBrand.targetDp.dp)
    if (ehHoje) m = m.border(1.dp, c.actionLink, forma)
    if (!temEvento) {
        Box(m.semantics { if (ehHoje) contentDescription = "Hoje, $semana, ${FiltroEventos.diaCurto(d.data)}, sem eventos" }, contentAlignment = Alignment.Center) {
            Text(d.numero.toString(), color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
        }
        return
    }
    val fundo = if (selecionado) c.actionPrimary else c.selection
    val texto = if (selecionado) c.actionOnPrimary else c.actionLink
    Box(
        m.clip(forma).background(fundo, forma)
            .clickable(role = Role.Button, onClickLabel = if (selecionado) "Limpar o filtro" else "Filtrar a lista por este dia") { aoEscolher(d.data) }
            .semantics { contentDescription = "Eventos de $semana, ${FiltroEventos.diaCurto(d.data)}"; selected = selecionado },
        contentAlignment = Alignment.Center,
    ) {
        Text(d.numero.toString(), color = texto, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
        Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp).size(4.dp).background(texto, CircleShape))
    }
}

/** Evento em destaque da lista (aba Próximos): o que está acontecendo ou o primeiro que vem, com a capa quando houver. */
@Composable
private fun DestaqueEvento(r: ResumoEventoApp, agora: Instant, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.lg.dp)
    val situacao = LogicaEventos.situacao(r.estado, r.inicio, r.terminaEm, agora)
    val rotulo = if (situacao == SituacaoEvento.ANDAMENTO) "Acontecendo agora" else "Próximo evento"
    val imagens = LocalImagens.current
    val capa by produceState<ImageBitmap?>(null, r.capaPath, imagens) {
        val caminho = r.capaPath
        value = if (caminho != null && imagens != null) imagens.carregar(listOf(caminho), larguraMaxPx = 1080).firstOrNull() else null
    }
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).clip(forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir o evento", onClick = aoAbrir),
    ) {
        capa?.let {
            Box {
                Image(it, null, Modifier.fillMaxWidth().heightIn(max = 180.dp), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                // Selo com fundo opaco (cor sólida do tema) para ler bem sobre qualquer imagem.
                Text(
                    rotulo, color = if (situacao == SituacaoEvento.ANDAMENTO) c.statusSuccess else c.textPrimary, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(EstagramSpacing.s3.dp).align(Alignment.TopStart).background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }
        Row(Modifier.padding(EstagramSpacing.s3.dp), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            BlocoData(r.inicio)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                if (capa == null) Text(rotulo, color = if (situacao == SituacaoEvento.ANDAMENTO) c.statusSuccess else c.actionLink, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                Text(r.titulo, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 3, overflow = TextOverflow.Ellipsis)
                Text(LogicaEventos.rotuloQuando(r.inicio, r.fim, r.diaInteiro), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text(r.local, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun LinhaEvento(r: ResumoEventoApp, agora: Instant, aoAbrir: () -> Unit, aoLembrar: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.lg.dp)
    val situacao = LogicaEventos.situacao(r.estado, r.inicio, r.terminaEm, agora)
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).clip(forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir o evento", onClick = aoAbrir)
            .padding(EstagramSpacing.s3.dp),
        horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        BlocoData(r.inicio)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(r.titulo, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            RotuloSituacao(situacao)
            Text(LogicaEventos.rotuloQuando(r.inicio, r.fim, r.diaInteiro, comSemana = false), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            Text(r.local, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        // Lembrar-me direto da lista (só enquanto o evento não terminou nem foi cancelado); o banco confere de novo.
        if (situacao == SituacaoEvento.PROXIMO || situacao == SituacaoEvento.ANDAMENTO) {
            val ativo = r.lembrete.ativo
            Box(
                Modifier.size(EstagramBrand.targetDp.dp).clip(CircleShape)
                    .clickable(role = Role.Button, onClickLabel = if (ativo) "Mudar o lembrete" else "Lembrar-me deste evento", onClick = aoLembrar)
                    .semantics { contentDescription = if (ativo) "Lembrete ativo" else "Lembrar-me" },
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Sino, null, tint = if (ativo) c.actionLink else c.textSecondary, modifier = Modifier.size(22.dp)) }
        } else if (r.lembrete.ativo) Icon(Icones.Sino, "Lembrete ativo", tint = c.actionLink, modifier = Modifier.size(20.dp))
    }
}
