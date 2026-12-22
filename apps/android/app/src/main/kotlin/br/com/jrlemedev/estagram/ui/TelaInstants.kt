package br.com.jrlemedev.estagram.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.BitmapFactory
import android.net.Uri
import android.view.WindowManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.instants.InstantsViewModel
import br.com.jrlemedev.estagram.instants.ReacaoInstant
import br.com.jrlemedev.estagram.rede.InstantEnviado
import br.com.jrlemedev.estagram.rede.InstantRecebido
import br.com.jrlemedev.estagram.instants.InstantVisto
import br.com.jrlemedev.estagram.sessao.Validacao
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import br.com.jrlemedev.estagram.rede.DestinatarioInstant
import kotlinx.coroutines.delay
import androidx.compose.foundation.layout.height
import androidx.compose.ui.text.style.TextAlign
import java.io.File
import java.time.Instant
import java.util.UUID

/** Central de Instants (UI-UX Instants v1.0): "Para você" (sem foto nem legenda antes de abrir) e "Enviados por você". */
@Composable
fun TelaInstants(modelo: InstantsViewModel, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    var novo by rememberSaveable { mutableStateOf<String?>(null) } // uri da foto recém-tirada
    var legenda by rememberSaveable { mutableStateOf("") } // sobrevive a "Tirar outra foto"
    var confirmarAbrir by rememberSaveable { mutableStateOf<String?>(null) } // só o id; nunca mídia
    val snack = remember { SnackbarHostState() }
    val tirar = rememberTirarFoto { novo = it }
    LaunchedEffect(Unit) { modelo.atualizar() }
    LaunchedEffect(s.aviso) {
        val aviso = s.aviso ?: return@LaunchedEffect
        modelo.limparAviso()
        // O sucesso do envio tem tela própria; o resto vira aviso curto.
        if (!aviso.startsWith("Instant enviado")) snack.showSnackbar(aviso)
    }
    // Instant aberto: tela cheia, protegida contra captura.
    s.visto?.let { v ->
        VisaoInstant(v, modelo)
        return
    }
    if (s.enviadoPara != null) {
        SucessoEnvio(s.enviadoPara!!, s.desfazivel != null, s.desfeito, modelo::desfazer) { modelo.concluirEnvio(); legenda = "" }
        return
    }
    if (novo != null) {
        NovoInstant(
            novo!!, legenda, { legenda = it }, s.enviando,
            aoCancelar = { novo = null; legenda = "" },
            aoRefazer = { novo = null; tirar() },
        ) { modelo.enviar(novo!!, legenda) { novo = null } }
        return
    }
    // Confirmar não consome nada: só "Abrir Instant" chama o servidor. O item sai da lista quando abre ou deixa de existir.
    val alvo = confirmarAbrir?.let { id -> s.recebidos.firstOrNull { it.id == id } }
    LaunchedEffect(alvo, confirmarAbrir, s.abrindo) { if (confirmarAbrir != null && alvo == null && !s.abrindo) confirmarAbrir = null }
    if (alvo != null) {
        ConfirmarAbertura(alvo, s.abrindo, aoVoltar = { confirmarAbrir = null }) { modelo.abrir(alvo.id) }
        return
    }
    BackHandler(onBack = aoVoltar)
    Box(Modifier.fillMaxSize().background(c.bgCanvas)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp)) {
            Voltar(aoVoltar)
            Heroi(tirar)
            SecaoTitulo("Para você", if (s.carregouUmaVez && s.erro == null) "${s.recebidos.size} ${if (s.recebidos.size == 1) "pendente" else "pendentes"}" else null)
            when {
                s.carregando && !s.carregouUmaVez -> CircularProgressIndicator()
                s.erro != null && !s.carregouUmaVez -> ErroTentar(s.erro!!, modelo::atualizar)
                s.recebidos.isEmpty() -> Vazio(Icones.OlhoOculto, "Nenhum Instant esperando", "Quando alguém que você segue e que segue você enviar um Instant, ele aparece aqui.")
                else -> s.recebidos.forEach { r -> ItemRecebido(r, s.abrindo, aoVer = { confirmarAbrir = r.id }, aoSilenciar = { modelo.silenciar(r.autorUsuario) }) }
            }
            NotaPrivacidade()
            SecaoTitulo("Enviados por você", if (s.carregouUmaVez && s.erro == null) "${s.enviados.size} ${if (s.enviados.size == 1) "ativo" else "ativos"}" else null)
            when {
                s.carregando && !s.carregouUmaVez -> Unit
                s.erro != null && !s.carregouUmaVez -> Unit
                s.enviados.isEmpty() -> Vazio(Icones.Enviar, "Nenhum Instant ativo", "Seus envios aparecem aqui por até 24 horas. Depois disso, somem.")
                else -> s.enviados.forEach { e -> ItemEnviado(e, s.destinatarios[e.id], modelo::carregarDestinatarios) }
            }
            Text("Instants silenciados ficam em Preferências.", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
        }
        SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun Voltar(aoVoltar: () -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.heightIn(min = EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icones.Voltar, null, tint = c.actionLink, modifier = Modifier.size(24.dp))
        Text("Voltar", color = c.actionLink, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun Heroi(aoEnviar: () -> Unit) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().background(c.selection.copy(alpha = 0.55f), RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s4.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Text("Instants", style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
        Text("Compartilhe uma foto do momento com quem também segue você.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icones.Olho, null, tint = c.actionLink, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
            Text("Uma única visualização", color = c.actionLink, style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Icon(Icones.Relogio, null, tint = c.actionLink, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
            Text("Até 24 h", color = c.actionLink, style = MaterialTheme.typography.labelMedium)
        }
        Button(onClick = aoEnviar, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) {
            Icon(Icones.Camera, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Enviar Instant")
        }
    }
}

@Composable
private fun SecaoTitulo(titulo: String, contagem: String?) {
    val c = LocalCores.current
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
        if (contagem != null) Text(contagem, color = c.textMuted, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
private fun Vazio(icone: androidx.compose.ui.graphics.vector.ImageVector, titulo: String, texto: String) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s5.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        Icon(icone, null, tint = c.actionLink, modifier = Modifier.size(28.dp))
        Text(titulo, color = c.textPrimary, style = MaterialTheme.typography.titleSmall)
        Text(texto, color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
    }
}

/** Falha de consulta nunca parece "vazio": mostra o erro e deixa tentar de novo. */
@Composable
private fun ErroTentar(msg: String, aoTentar: () -> Unit) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Text(msg, color = c.statusError)
        Text("Isso não quer dizer que não haja Instants.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        Button(onClick = aoTentar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Tentar de novo") }
    }
}

@Composable
private fun NotaPrivacidade() {
    val c = LocalCores.current
    Row(Modifier.fillMaxWidth().border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s3.dp), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Icon(Icones.Cadeado, null, tint = c.actionLink, modifier = Modifier.size(20.dp))
        Column {
            Text("Veja no seu tempo", color = c.textPrimary, style = MaterialTheme.typography.titleSmall)
            Text("A foto só será revelada quando você confirmar a abertura. Não compartilhe sem permissão.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
    }
}

private fun expira(iso: String, agora: Instant = Instant.now()): String {
    val t = try { java.time.OffsetDateTime.parse(iso).toInstant() } catch (_: Exception) { return "" }
    val min = java.time.Duration.between(agora, t).toMinutes().coerceAtLeast(0)
    return if (min < 60) "Expira em $min min" else "Expira em ${min / 60} h"
}

/** Cartão de Instant recebido. Sem foto, miniatura nem legenda: só quem enviou, quando e a validade. */
@Composable
private fun ItemRecebido(r: InstantRecebido, ocupado: Boolean, aoVer: () -> Unit, aoSilenciar: () -> Unit) {
    val c = LocalCores.current
    var silenciando by rememberSaveable(r.id) { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s4.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.border(2.dp, c.actionPrimary, CircleShape).padding(3.dp)) { AvatarIniciais(r.autorNome, 40.dp) }
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                Text(r.autorNome, color = c.textPrimary, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text("@${r.autorUsuario} · ${Tempo.relativo(r.criadoEm, Instant.now())}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
            }
            Box(Modifier.size(7.dp).background(c.actionLink, CircleShape)); Spacer(Modifier.width(5.dp))
            Text("Novo", color = c.actionLink, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
        }
        Row(Modifier.fillMaxWidth().background(c.bgRaised, RoundedCornerShape(EstagramRadius.sm.dp)).padding(EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icones.OlhoOculto, null, tint = c.actionLink, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
            Text("Visualização única", color = c.textSecondary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
            Icon(Icones.Relogio, null, tint = c.actionLink, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
            Text(expira(r.expiraEm), color = c.textSecondary, style = MaterialTheme.typography.labelMedium)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            Button(onClick = aoVer, enabled = !ocupado, modifier = Modifier.weight(1f).heightIn(min = 46.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) {
                Icon(Icones.Olho, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Ver Instant")
            }
            OutlinedButton(
                onClick = { silenciando = true }, modifier = Modifier.size(46.dp).semantics { contentDescription = "Silenciar Instants de ${r.autorNome}" },
                contentPadding = PaddingValues(0.dp), shape = RoundedCornerShape(EstagramRadius.md.dp),
            ) { Icon(Icones.Silenciar, null, modifier = Modifier.size(20.dp)) }
        }
    }
    if (silenciando) DialogoConfirmar(
        "Silenciar Instants de ${r.autorNome}?", "Você deixa de receber e de ser avisado dos Instants novos de @${r.autorUsuario}. Ela não é avisada; você pode voltar a receber em Preferências.",
        "Silenciar", { silenciando = false },
    ) { silenciando = false; aoSilenciar() }
}

@Composable
private fun ItemEnviado(e: InstantEnviado, destinatarios: List<DestinatarioInstant>?, aoExpandir: (String) -> Unit) {
    val c = LocalCores.current
    var aberto by rememberSaveable(e.id) { mutableStateOf(e.destinatarios == 1) }
    LaunchedEffect(aberto) { if (aberto) aoExpandir(e.id) }
    val total = e.destinatarios
    val fracao = if (total > 0) (e.vistos.toFloat() / total).coerceIn(0f, 1f) else 0f
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s4.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(42.dp).background(c.selection, RoundedCornerShape(EstagramRadius.md.dp)), contentAlignment = Alignment.Center) {
                Icon(Icones.Enviar, null, tint = c.actionLink, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                Text(e.legenda?.takeIf { it.isNotBlank() } ?: "Sem legenda", color = c.textPrimary, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text("${Tempo.relativo(e.criadoEm, Instant.now())} · ${expira(e.expiraEm)}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("${e.vistos} de $total ${if (total == 1) "visualização" else "visualizações"}", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Text(if (e.reacoes > 0) "${e.reacoes} ${if (e.reacoes == 1) "reação" else "reações"}" else "Sem reações", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
        Box(
            Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(c.bgRaised)
                .semantics { if (total > 0) progressBarRangeInfo = ProgressBarRangeInfo(e.vistos.coerceAtMost(total).toFloat(), 0f..total.toFloat()); contentDescription = "Visualizações" },
        ) { Box(Modifier.fillMaxWidth(fracao).fillMaxHeight().background(c.statusSuccess)) }
        Row(
            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = if (aberto) "Recolher destinatários" else "Ver destinatários") { aberto = !aberto },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Destinatários ($total)", color = c.actionLink, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Icon(Icones.Baixo, null, tint = c.actionLink, modifier = Modifier.size(20.dp))
        }
        if (aberto) {
            if (destinatarios == null) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            else destinatarios.forEach { d ->
                val reacao = ReacaoInstant.entries.firstOrNull { it.codigo == d.reacao }
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    AvatarIniciais(d.nome, 32.dp)
                    Spacer(Modifier.width(EstagramSpacing.s3.dp))
                    Column(Modifier.weight(1f)) {
                        Text(d.nome, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                        Text("@${d.usuario}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
                    }
                    val situacao = when {
                        reacao != null -> "${reacao.emoji} Reagiu"
                        d.vistoEm != null -> "Viu ${Tempo.relativo(d.vistoEm, Instant.now())}"
                        else -> "Ainda não viu"
                    }
                    Text(situacao, color = if (d.vistoEm != null) c.statusSuccess else c.textMuted, style = MaterialTheme.typography.labelMedium, modifier = Modifier.semantics { if (reacao != null) contentDescription = "Reagiu: ${reacao.rotulo}" })
                }
            }
        }
    }
}

/** Confirmação antes de abrir: nada é consumido até "Abrir Instant". */
@Composable
private fun ConfirmarAbertura(r: InstantRecebido, abrindo: Boolean, aoVoltar: () -> Unit, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    BackHandler(enabled = !abrindo, onBack = aoVoltar)
    Column(Modifier.fillMaxSize().background(c.bgCanvas).verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp)) {
        if (!abrindo) Voltar(aoVoltar)
        Column(
            Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s5.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AvatarIniciais(r.autorNome, 52.dp)
                Spacer(Modifier.width(EstagramSpacing.s3.dp))
                Column {
                    Text(r.autorNome, color = c.textPrimary, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("@${r.autorUsuario}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
                }
            }
            Box(Modifier.size(76.dp).background(c.selection, RoundedCornerShape(EstagramRadius.xl.dp)), contentAlignment = Alignment.Center) {
                Icon(Icones.OlhoOculto, null, tint = c.actionLink, modifier = Modifier.size(37.dp))
            }
            Text("Instant de ${r.autorNome}", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
            Text("Você poderá ver esta foto apenas uma vez. Depois de abrir, ela não poderá ser vista novamente.", color = c.textSecondary, textAlign = TextAlign.Center)
            Row(Modifier.fillMaxWidth().background(c.bgRaised, RoundedCornerShape(EstagramRadius.sm.dp)).padding(EstagramSpacing.s3.dp), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Icon(Icones.Cadeado, null, tint = c.actionLink, modifier = Modifier.size(18.dp))
                Text("Não compartilhe a foto sem a permissão de quem enviou. Você pode voltar agora sem consumir o Instant. ${expira(r.expiraEm)}.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                OutlinedButton(onClick = aoVoltar, enabled = !abrindo, modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) { Text("Agora não") }
                BotaoCarregando("Abrir Instant", "Abrindo…", abrindo, Modifier.weight(1f), aoClicar = aoAbrir)
            }
        }
    }
}

/** Devolve a ação que abre a câmera do sistema; a foto vai para o cache privado do app e é apagada depois do envio. */
@Composable
private fun rememberTirarFoto(onFoto: (String) -> Unit): () -> Unit {
    val contexto = LocalContext.current
    var pendente by rememberSaveable { mutableStateOf<String?>(null) }
    val lancador = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val u = pendente; pendente = null
        if (ok && u != null) onFoto(u)
        else if (u != null) runCatching { contexto.contentResolver.delete(Uri.parse(u), null, null) }
    }
    return {
        val pasta = File(contexto.cacheDir, "instants").apply { mkdirs() }
        val arquivo = File(pasta, "${UUID.randomUUID()}.jpg")
        val uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.arquivos", arquivo)
        pendente = uri.toString()
        lancador.launch(uri)
    }
}

@Composable
private fun Etapas(passo: Int, concluido: Boolean = false) {
    val c = LocalCores.current
    Row(Modifier.fillMaxWidth().semantics { contentDescription = "Etapa $passo de 3" }, verticalAlignment = Alignment.CenterVertically) {
        listOf("Capturar", "Revisar", "Enviar").forEachIndexed { k, nome ->
            val n = k + 1
            val feita = n < passo || (concluido && n == passo)
            val ativa = n == passo && !concluido
            if (k > 0) Box(Modifier.width(18.dp).height(1.dp).background(c.borderSubtle))
            Box(
                Modifier.size(24.dp).background(if (ativa) c.selection else c.bgSurface, CircleShape).border(1.dp, if (ativa) c.actionLink else c.borderSubtle, CircleShape),
                contentAlignment = Alignment.Center,
            ) { Text(if (feita) "✓" else "$n", color = if (feita) c.statusSuccess else if (ativa) c.actionLink else c.textMuted, style = MaterialTheme.typography.labelSmall) }
            Spacer(Modifier.width(5.dp))
            Text(nome, color = if (feita) c.statusSuccess else if (ativa) c.actionLink else c.textMuted, style = MaterialTheme.typography.labelMedium, fontWeight = if (ativa) FontWeight.SemiBold else FontWeight.Normal)
            Spacer(Modifier.width(5.dp))
        }
    }
}

@Composable
private fun NovoInstant(uri: String, legenda: String, aoMudarLegenda: (String) -> Unit, enviando: Boolean, aoCancelar: () -> Unit, aoRefazer: () -> Unit, aoEnviar: () -> Unit) {
    val c = LocalCores.current
    val contexto = LocalContext.current
    fun apagar() { runCatching { contexto.contentResolver.delete(Uri.parse(uri), null, null) } }
    BackHandler(enabled = !enviando) { apagar(); aoCancelar() }
    val previa = remember(uri) {
        runCatching {
            contexto.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 4 }) }?.asImageBitmap()
        }.getOrNull()
    }
    val pontos = Validacao.pontos(legenda)
    Column(
        Modifier.fillMaxSize().background(c.bgCanvas).imePadding().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Text("Novo Instant", style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
        Text("Revise a foto e envie. Não há galeria, vídeo nem escolha de destinatários.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
        Etapas(if (enviando) 3 else 2)
        if (previa != null) Image(previa, "Prévia da foto do Instant", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).clip(RoundedCornerShape(EstagramRadius.md.dp)).background(c.bgRaised))
        OutlinedTextField(
            value = legenda, onValueChange = { aoMudarLegenda(it.take(150)) }, modifier = Modifier.fillMaxWidth(), enabled = !enviando, singleLine = true,
            label = { Text("Legenda (opcional)") }, isError = pontos > 100, supportingText = { Text("$pontos/100") },
        )
        Text("Vai para quem você segue e também segue você. Cada pessoa vê uma vez e some em até 24 horas.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        BotaoCarregando(
            "Enviar Instant", "Enviando…", enviando, enabled = pontos <= 100,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { aoEnviar() }
        OutlinedButton(
            onClick = { apagar(); aoRefazer() }, enabled = !enviando,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text("Tirar outra foto") }
        OutlinedButton(
            onClick = { apagar(); aoCancelar() }, enabled = !enviando,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text("Descartar") }
    }
}

/** Sucesso só depois da confirmação do servidor, com a contagem real. O desfazer vale por até 10 s, se ninguém abriu. */
@Composable
private fun SucessoEnvio(para: Int, podeDesfazer: Boolean, desfeito: Boolean, aoDesfazer: () -> Unit, aoConcluir: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoConcluir)
    var restante by remember { mutableIntStateOf((InstantsViewModel.JANELA_DESFAZER_MS / 1000).toInt()) }
    LaunchedEffect(podeDesfazer) { while (podeDesfazer && restante > 0) { delay(1000); restante -= 1 } }
    Column(Modifier.fillMaxSize().background(c.bgCanvas).verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp)) {
        Etapas(3, concluido = !desfeito)
        Column(
            Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.lg.dp)).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s5.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp),
        ) {
            Box(Modifier.size(76.dp).background(c.selection, RoundedCornerShape(EstagramRadius.xl.dp)), contentAlignment = Alignment.Center) {
                Icon(Icones.Check, null, tint = c.statusSuccess, modifier = Modifier.size(37.dp))
            }
            Text(if (desfeito) "Instant desfeito" else "Instant enviado", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
            Text(
                if (desfeito) "Ninguém chegou a ver. A foto foi descartada."
                else "Enviado para $para ${if (para == 1) "pessoa" else "pessoas"}. Cada uma vê uma única vez e some em 24 horas.",
                color = c.textSecondary, textAlign = TextAlign.Center,
            )
            if (!desfeito && podeDesfazer && restante > 0) OutlinedButton(onClick = aoDesfazer, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Desfazer ($restante s)") }
            Button(onClick = aoConcluir, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) { Text("Ver meus Instants") }
        }
    }
}

private fun Context.atividade(): Activity? {
    var c = this
    while (c is ContextWrapper) { if (c is Activity) return c; c = c.baseContext }
    return null
}

/** Mostra o Instant. Enquanto estiver aberta, a janela não aparece em capturas de tela nem na lista de apps recentes. */
@Composable
private fun VisaoInstant(v: InstantVisto, modelo: InstantsViewModel) {
    val c = LocalCores.current
    val contexto = LocalContext.current
    DisposableEffect(Unit) {
        val janela = contexto.atividade()?.window
        janela?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { janela?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }
    BackHandler(onBack = modelo::fechar)
    val imagem = remember(v.id) { BitmapFactory.decodeByteArray(v.imagem, 0, v.imagem.size)?.asImageBitmap() }
    var denunciando by remember { mutableStateOf(false) }
    var silenciando by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(c.bgCanvas).verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AvatarIniciais(v.autorNome, 44.dp)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                Text("Instant de ${v.autorNome}", color = c.textPrimary, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                Text("@${v.autorUsuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
            Row(Modifier.background(c.bgRaised, CircleShape).padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icones.OlhoOculto, null, tint = c.textSecondary, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(4.dp))
                Text("Visualização única", color = c.textSecondary, style = MaterialTheme.typography.labelSmall)
            }
        }
        Box(Modifier.fillMaxWidth().heightIn(min = 240.dp, max = 520.dp).clip(RoundedCornerShape(EstagramRadius.md.dp)).background(c.bgRaised), contentAlignment = Alignment.Center) {
            if (imagem != null) Image(imagem, "Foto enviada por ${v.autorNome}", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().heightIn(max = 520.dp))
            else Text("Não foi possível mostrar a imagem.", color = c.textSecondary)
        }
        v.legenda?.takeIf { it.isNotBlank() }?.let { Text(it, color = c.textPrimary, style = MaterialTheme.typography.bodyLarge) }
        Text("Esta foto não poderá ser vista de novo.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        Text("Reagir", color = c.textPrimary, style = MaterialTheme.typography.titleSmall, modifier = Modifier.semantics { heading() })
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp), modifier = Modifier.fillMaxWidth()) {
            ReacaoInstant.entries.forEach { r ->
                val escolhida = v.reacao == r
                OutlinedButton(
                    onClick = { modelo.reagir(r) }, enabled = v.reacao == null,
                    modifier = Modifier.weight(1f).heightIn(min = 56.dp).semantics { contentDescription = "Reagir com ${r.rotulo}" + if (escolhida) ", escolhida" else "" },
                    contentPadding = PaddingValues(0.dp),
                    border = androidx.compose.foundation.BorderStroke(if (escolhida) 2.dp else 1.dp, if (escolhida) c.actionPrimary else c.borderControl),
                ) { Text(r.emoji) }
            }
        }
        Button(onClick = modelo::fechar, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) { Text("Fechar Instant") }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = { denunciando = true }, modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp)) { Text("Denunciar") }
            OutlinedButton(onClick = { silenciando = true }, modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp)) { Text("Silenciar") }
        }
    }
    if (denunciando) DialogoDenunciar("Denunciar este Instant", { denunciando = false }) { motivo, detalhe -> modelo.denunciar(motivo, detalhe) { denunciando = false } }
    if (silenciando) DialogoConfirmar(
        "Silenciar @${v.autorUsuario}?", "Você deixa de ver e de ser avisado dos Instants dessa pessoa.", "Silenciar", { silenciando = false },
    ) { modelo.silenciarRemetente { silenciando = false } }
}
