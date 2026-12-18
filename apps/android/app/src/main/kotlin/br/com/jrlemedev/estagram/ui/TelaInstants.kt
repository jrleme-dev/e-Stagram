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
import br.com.jrlemedev.estagram.sessao.Validacao
import java.io.File
import java.time.Instant
import java.util.UUID

/** Central de Instants: o que chegou, o que eu enviei e o botão de tirar uma foto. */
@Composable
fun TelaInstants(modelo: InstantsViewModel, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    var novo by rememberSaveable { mutableStateOf<String?>(null) } // uri da foto recém-tirada
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(Unit) { modelo.atualizar() }
    LaunchedEffect(s.aviso) {
        val aviso = s.aviso ?: return@LaunchedEffect
        modelo.limparAviso()
        if (s.desfazivel != null && aviso.startsWith("Instant enviado")) {
            val r = snack.showSnackbar(aviso, actionLabel = "Desfazer", duration = androidx.compose.material3.SnackbarDuration.Long)
            if (r == SnackbarResult.ActionPerformed) modelo.desfazer()
        } else snack.showSnackbar(aviso)
    }
    // Instant aberto: tela cheia, protegida contra captura.
    s.visto?.let { v ->
        VisaoInstant(v, modelo)
        return
    }
    if (novo != null) {
        NovoInstant(novo!!, s.enviando, aoCancelar = { novo = null }) { legenda -> modelo.enviar(novo!!, legenda) { novo = null } }
        return
    }
    BackHandler(onBack = aoVoltar)
    // Abrir consome o Instant (visualização única): só chama o modelo depois da confirmação. Guarda só o id, nunca mídia.
    var confirmarAbrir by rememberSaveable { mutableStateOf<String?>(null) }
    confirmarAbrir?.let { id ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmarAbrir = null },
            title = { Text("Abrir uma vez?") },
            text = { Text("Este Instant só pode ser visto uma vez. Depois de aberto, ele some para você.") },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { confirmarAbrir = null; modelo.abrir(id) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Abrir agora") } },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { confirmarAbrir = null }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Agora não") } },
        )
    }
    Box(Modifier.fillMaxSize().background(c.bgCanvas)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
                Text("Instants", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
            }
            Text(
                "Uma foto tirada agora, enviada a quem você segue e te segue. Cada pessoa vê uma única vez e some em 24 horas.",
                color = c.textSecondary, style = MaterialTheme.typography.bodyMedium,
            )
            TirarFoto(onFoto = { novo = it })
            Text("Para ver", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
            when {
                s.carregando && !s.carregouUmaVez -> CircularProgressIndicator()
                s.erro != null -> Column { Text(s.erro!!, color = c.textSecondary); Button(onClick = modelo::atualizar) { Text("Tentar de novo") } }
                s.recebidos.isEmpty() -> Text("Nenhum Instant novo.", color = c.textSecondary)
                else -> s.recebidos.forEach { r -> ItemRecebido(r, s.abrindo) { confirmarAbrir = r.id } }
            }
            Text("Enviados por você", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
            if (s.enviados.isEmpty() && s.carregouUmaVez) Text("Você não enviou Instants nas últimas 24 horas.", color = c.textSecondary)
            s.enviados.forEach { ItemEnviado(it) }
        }
        SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
    }
}

/** Pede a câmera do sistema e devolve a uri da foto (arquivo no cache privado do app, apagado depois do envio). */
@Composable
private fun TirarFoto(onFoto: (String) -> Unit) {
    val contexto = LocalContext.current
    var pendente by rememberSaveable { mutableStateOf<String?>(null) }
    val lancador = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val u = pendente; pendente = null
        if (ok && u != null) onFoto(u)
        else if (u != null) runCatching { contexto.contentResolver.delete(Uri.parse(u), null, null) }
    }
    Button(
        onClick = {
            val pasta = File(contexto.cacheDir, "instants").apply { mkdirs() }
            val arquivo = File(pasta, "${UUID.randomUUID()}.jpg")
            val uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.arquivos", arquivo)
            pendente = uri.toString()
            lancador.launch(uri)
        },
        modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
    ) { Icon(Icones.Camera, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Tirar uma foto") }
}

@Composable
private fun NovoInstant(uri: String, enviando: Boolean, aoCancelar: () -> Unit, aoEnviar: (String) -> Unit) {
    val c = LocalCores.current
    val contexto = LocalContext.current
    var legenda by rememberSaveable { mutableStateOf("") }
    BackHandler(enabled = !enviando) {
        runCatching { contexto.contentResolver.delete(Uri.parse(uri), null, null) }; aoCancelar()
    }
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
        Text("Novo Instant", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        if (previa != null) Image(previa, "Prévia da foto do Instant", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp))
        OutlinedTextField(
            value = legenda, onValueChange = { legenda = it.take(150) }, modifier = Modifier.fillMaxWidth(), enabled = !enviando,
            label = { Text("Legenda (opcional)") }, isError = pontos > 100, supportingText = { Text("$pontos/100") },
        )
        BotaoCarregando(
            "Enviar para seus seguidores mútuos", "Enviando…", enviando, enabled = pontos <= 100,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { aoEnviar(legenda) }
        OutlinedButton(
            onClick = { runCatching { contexto.contentResolver.delete(Uri.parse(uri), null, null) }; aoCancelar() }, enabled = !enviando,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text("Descartar") }
    }
}

@Composable
private fun ItemRecebido(r: InstantRecebido, ocupado: Boolean, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AvatarIniciais(r.autorNome, 40.dp)
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Column(Modifier.weight(1f)) {
            Text(r.autorNome, color = c.textPrimary, style = MaterialTheme.typography.titleSmall)
            Text("@${r.autorUsuario} · ${Tempo.relativo(r.criadoEm, Instant.now())}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
        Button(onClick = aoAbrir, enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver") }
    }
}

@Composable
private fun ItemEnviado(e: InstantEnviado) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp)) {
        Text(e.legenda?.takeIf { it.isNotBlank() } ?: "Sem legenda", color = c.textPrimary)
        Text(
            "${e.vistos} de ${e.destinatarios} viram · ${e.reacoes} ${if (e.reacoes == 1) "reação" else "reações"} · ${Tempo.relativo(e.criadoEm, Instant.now())}",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
    }
}

private fun Context.atividade(): Activity? {
    var c = this
    while (c is ContextWrapper) { if (c is Activity) return c; c = c.baseContext }
    return null
}

/** Mostra o Instant. Enquanto estiver aberta, a janela não aparece em capturas de tela nem na lista de apps recentes. */
@Composable
private fun VisaoInstant(v: br.com.jrlemedev.estagram.instants.InstantVisto, modelo: InstantsViewModel) {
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
    Column(Modifier.fillMaxSize().background(c.bgCanvas).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AvatarIniciais(v.autorNome, 40.dp)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                Text(v.autorNome, color = c.textPrimary, style = MaterialTheme.typography.titleSmall)
                Text("@${v.autorUsuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = modelo::fechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Fechar") }
        }
        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            if (imagem != null) Image(imagem, "Instant de @${v.autorUsuario}", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize())
            else Text("Não foi possível mostrar a imagem.", color = c.textSecondary)
        }
        v.legenda?.takeIf { it.isNotBlank() }?.let { Text(it, color = c.textPrimary, style = MaterialTheme.typography.bodyLarge) }
        Text("Só dá para ver uma vez. Ao fechar, este Instant some para você.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp), modifier = Modifier.fillMaxWidth()) {
            ReacaoInstant.entries.forEach { r ->
                val escolhida = v.reacao == r
                OutlinedButton(
                    onClick = { modelo.reagir(r) }, enabled = v.reacao == null,
                    modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Reagir com ${r.rotulo}" + if (escolhida) ", escolhida" else "" },
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                ) { Text(r.emoji) }
            }
        }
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
