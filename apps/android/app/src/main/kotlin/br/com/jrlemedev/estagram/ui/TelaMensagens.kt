package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.mensagens.ConversaViewModel
import br.com.jrlemedev.estagram.mensagens.ConversasViewModel
import br.com.jrlemedev.estagram.mensagens.LogicaMensagens
import br.com.jrlemedev.estagram.rede.ConversaApp
import br.com.jrlemedev.estagram.rede.MensagemApp
import java.time.Instant

@Composable
private fun TopoSimples(titulo: String, aoVoltar: () -> Unit, acoes: @Composable () -> Unit = {}) {
    val c = LocalCores.current
    Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
            contentAlignment = Alignment.Center,
        ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
        Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, maxLines = 1, modifier = Modifier.weight(1f).semantics { heading() })
        acoes()
    }
}

/** Caixa de entrada. Atualiza a cada 30 s enquanto o app está visível. */
@Composable
fun TelaConversas(modelo: ConversasViewModel, aoAbrir: (String) -> Unit, aoConfig: () -> Unit, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    EnquantoVisivel { var primeira = true; while (true) { modelo.atualizar(silencioso = !primeira); primeira = false; kotlinx.coroutines.delay(LogicaMensagens.INTERVALO_LISTA_MS) } }
    val agora = Instant.now()
    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        TopoSimples("Conversas", aoVoltar) {
            Box(
                Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Preferências de conversas e bloqueios", onClick = aoConfig),
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Opcoes, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                s.carregando && !s.carregouUmaVez -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                s.erro != null && s.conversas.isEmpty() -> Column(Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(s.erro!!, color = c.textSecondary)
                    Button(onClick = { modelo.atualizar() }) { Text("Tentar de novo") }
                }
                s.carregouUmaVez && s.conversas.isEmpty() -> Text(
                    "Nenhuma conversa ainda. Abra o perfil de alguém que segue você e que você segue para mandar uma mensagem.",
                    color = c.textSecondary, modifier = Modifier.padding(EstagramSpacing.s4.dp),
                )
                else -> LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
                    verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
                ) { items(s.conversas, key = { it.id }) { ItemConversa(it, agora) { aoAbrir(it.id) } } }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
    }
}

private fun nomeDe(c: ConversaApp) = if (c.indisponivel || c.nome == null) "Conta indisponível" else c.nome

@Composable
private fun ItemConversa(conv: ConversaApp, agora: Instant, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    val quando = conv.ultimaEm?.let { Tempo.relativo(it, agora) }.orEmpty()
    val previa = when {
        conv.ultimaRemovida -> "Mensagem apagada"
        conv.ultimoTexto != null -> (if (conv.ultimaMinha) "Você: " else "") + conv.ultimoTexto
        else -> ""
    }
    val temNova = conv.naoLidas > 0
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir conversa", onClick = aoAbrir)
            .heightIn(min = 76.dp).padding(EstagramSpacing.s3.dp)
            .semantics(mergeDescendants = true) {
                contentDescription = (if (temNova) "${conv.naoLidas} não lidas. " else "") + nomeDe(conv) + ". " + previa + ". " + quando
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AvatarIniciais(nomeDe(conv), 44.dp, conv.outroId)
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Column(Modifier.weight(1f)) {
            Text(nomeDe(conv), color = c.textPrimary, fontWeight = if (temNova) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
            // Texto puro, nunca interpretado como HTML nem link.
            Text(previa, color = c.textSecondary, style = MaterialTheme.typography.bodySmall, maxLines = 1)
        }
        Spacer(Modifier.width(EstagramSpacing.s2.dp))
        Column(horizontalAlignment = Alignment.End) {
            Text(quando, color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            if (temNova && !conv.silenciada) Box(Modifier.padding(top = 4.dp).size(10.dp).background(c.actionPrimary, CircleShape))
            else if (conv.silenciada) Text("silenciada", color = c.textMuted, style = MaterialTheme.typography.labelSmall)
        }
    }
}

/** Uma conversa. Consulta só o novo a cada 3–10 s, só com o app visível. */
@Composable
fun TelaConversa(modelo: ConversaViewModel, aoVoltar: () -> Unit, aoVerPerfil: (String) -> Unit, aoRemover: () -> Unit = aoVoltar, aoTerminarRemocao: (Boolean) -> Unit = {}) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    LaunchedEffect(Unit) { modelo.carregar() }
    EnquantoVisivel { while (true) { kotlinx.coroutines.delay(LogicaMensagens.intervaloMs(modelo.msSemNovidade())); modelo.sondar() } }
    var texto by rememberSaveable { mutableStateOf("") }
    var respondendo by remember { mutableStateOf<MensagemApp?>(null) }
    var editando by remember { mutableStateOf<MensagemApp?>(null) }
    var acaoEm by remember { mutableStateOf<MensagemApp?>(null) }
    var denunciando by remember { mutableStateOf<MensagemApp?>(null) }
    var apagandoConversa by remember { mutableStateOf(false) }
    var bloqueando by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    val lista = rememberLazyListState()
    val ultimoId = s.mensagens.lastOrNull()?.id
    LaunchedEffect(ultimoId) { if (s.mensagens.isNotEmpty()) lista.animateScrollToItem(s.mensagens.lastIndex) }
    val nome = if (s.indisponivel || s.estado?.nome == null) "Conta indisponível" else s.estado!!.nome!!
    val usuario = s.estado?.usuario
    val agoraS = Instant.now().epochSecond

    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        TopoSimples(nome, aoVoltar) {
            Box {
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Mais opções da conversa") { menu = true },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Opcoes, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = c.bgSurface) {
                    if (!s.indisponivel && usuario != null) DropdownMenuItem(text = { Text("Ver perfil", color = c.textPrimary) }, onClick = { menu = false; aoVerPerfil(usuario) })
                    DropdownMenuItem(text = { Text(if (s.silenciada) "Reativar avisos" else "Silenciar conversa", color = c.textPrimary) }, onClick = { menu = false; modelo.alternarSilencio() })
                    DropdownMenuItem(text = { Text("Apagar conversa para mim", color = c.textPrimary) }, onClick = { menu = false; apagandoConversa = true })
                    if (!s.indisponivel) DropdownMenuItem(text = { Text("Bloquear", color = c.statusError) }, onClick = { menu = false; bloqueando = true })
                }
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                s.carregando && !s.carregouUmaVez -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                s.erro != null && !s.carregouUmaVez -> Column(Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(s.erro!!, color = c.textSecondary)
                    Button(onClick = modelo::carregar) { Text("Tentar de novo") }
                }
                else -> LazyColumn(
                    Modifier.fillMaxSize(), state = lista,
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
                    verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
                ) {
                    if (s.temMais) item { TextButton(onClick = modelo::carregarAnteriores, modifier = Modifier.fillMaxWidth()) { Text("Ver mensagens anteriores") } }
                    items(s.mensagens, key = { it.id }) { m ->
                        Balao(m, s.lidoAte, agoraS, aoToque = { if (!m.pendente && m.removidaEm == null) acaoEm = m })
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
        if (!s.podeEnviar) {
            Text(
                if (s.indisponivel) "Esta conta não está disponível." else "Vocês precisam se seguir mutuamente para trocar novas mensagens.",
                color = c.textSecondary, style = MaterialTheme.typography.bodySmall, modifier = Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp),
            )
        } else {
            (editando ?: respondendo)?.let { alvo ->
                Row(Modifier.fillMaxWidth().background(c.bgSurface).padding(horizontal = EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        (if (editando != null) "Editando: " else "Respondendo: ") + (alvo.texto ?: ""),
                        color = c.textSecondary, style = MaterialTheme.typography.bodySmall, maxLines = 1, modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { if (editando != null) texto = ""; editando = null; respondendo = null }) { Text("Cancelar") }
                }
            }
            val validoAgora = LogicaMensagens.texto(texto) != null
            // O contador fica abaixo da linha (não dentro do campo), para o botão centralizar com o campo.
            Row(Modifier.fillMaxWidth().padding(start = EstagramSpacing.s2.dp, end = EstagramSpacing.s2.dp, top = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = texto, onValueChange = { texto = it.take(LogicaMensagens.LIMITE_TEXTO + 50) }, modifier = Modifier.weight(1f),
                    minLines = 1, maxLines = 4, label = { Text("Mensagem") },
                )
                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                Button(
                    enabled = validoAgora && !s.enviando,
                    onClick = {
                        modelo.enviar(texto, respondendo, editando) { ok -> if (ok) { texto = ""; respondendo = null; editando = null } }
                    },
                    modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text(if (editando != null) "Salvar" else "Enviar") }
            }
            Text(
                "${br.com.jrlemedev.estagram.sessao.Validacao.pontos(texto)}/${LogicaMensagens.LIMITE_TEXTO}",
                color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s1.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.End,
            )
        }
    }

    acaoEm?.let { m ->
        AlertDialog(
            onDismissRequest = { acaoEm = null },
            title = { Text("Mensagem") },
            text = {
                Column {
                    if (s.podeEnviar) TextButton(onClick = { respondendo = m; editando = null; acaoEm = null }) { Text("Responder") }
                    if (m.minha && LogicaMensagens.podeEditar(m, agoraS)) TextButton(onClick = { editando = m; respondendo = null; texto = m.texto.orEmpty(); acaoEm = null }) { Text("Editar") }
                    if (m.minha) TextButton(onClick = { modelo.apagar(m); acaoEm = null }) { Text("Apagar para todos", color = c.statusError) }
                    if (!m.minha) TextButton(onClick = { denunciando = m; acaoEm = null }) { Text("Denunciar") }
                }
            },
            confirmButton = { TextButton(onClick = { acaoEm = null }) { Text("Fechar") } },
        )
    }
    denunciando?.let { m ->
        DialogoDenunciar("Denunciar esta mensagem", { denunciando = null }) { motivo, detalhe ->
            modelo.denunciar(m, motivo, detalhe); denunciando = null
        }
    }
    if (apagandoConversa) AlertDialog(
        onDismissRequest = { apagandoConversa = false },
        title = { Text("Apagar conversa para mim?") },
        text = { Text("Some só para você. A outra pessoa continua vendo. Se ela escrever de novo, a conversa volta, sem o histórico antigo.") },
        confirmButton = { TextButton(onClick = { apagandoConversa = false; modelo.apagarConversa(aoRemover, aoTerminarRemocao) }) { Text("Apagar") } },
        dismissButton = { TextButton(onClick = { apagandoConversa = false }) { Text("Cancelar") } },
    )
    if (bloqueando) AlertDialog(
        onDismissRequest = { bloqueando = false },
        title = { Text("Bloquear $nome?") },
        text = { Text("Vocês deixam de se seguir, e nenhum dos dois consegue mandar mensagem, seguir ou marcar o outro. Dá para desbloquear em Conversas, nas preferências.") },
        confirmButton = { TextButton(onClick = { bloqueando = false; modelo.bloquearOutro(aoRemover, aoTerminarRemocao) }) { Text("Bloquear", color = c.statusError) } },
        dismissButton = { TextButton(onClick = { bloqueando = false }) { Text("Cancelar") } },
    )
}

@Composable
private fun Balao(m: MensagemApp, lidoAte: Long?, agoraS: Long, aoToque: () -> Unit) {
    val c = LocalCores.current
    val removida = m.removidaEm != null
    val fundo = if (m.minha) c.actionPrimary else c.bgRaised
    val corTexto = if (m.minha) c.actionOnPrimary else c.textPrimary
    val quando = Tempo.relativo(m.criadaEm, Instant.ofEpochSecond(agoraS))
    val visto = m.minha && !m.pendente && !removida && lidoAte != null && m.id <= lidoAte
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
    val limite = maxWidth * 0.82f
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (m.minha) Arrangement.End else Arrangement.Start) {
        Column(
            Modifier.widthIn(max = limite).background(fundo, formaBalao(m.minha))
                .clickable(role = Role.Button, onClickLabel = "Ações da mensagem", onClick = aoToque).padding(EstagramSpacing.s3.dp)
                .semantics(mergeDescendants = true) {
                    contentDescription = (if (m.minha) "Você: " else "") + (if (removida) "mensagem apagada" else m.texto.orEmpty()) + ". " + quando + (if (visto) ". Visto" else "")
                },
        ) {
            if (m.respostaA != null) {
                // A mensagem original aparece num retângulo à parte, com barra lateral e fundo próprio, para ficar claro a qual texto se responde.
                Row(
                    Modifier.fillMaxWidth().padding(bottom = EstagramSpacing.s2.dp)
                        .background(c.bgCanvas, RoundedCornerShape(EstagramRadius.sm.dp))
                        .border(1.dp, c.borderControl, RoundedCornerShape(EstagramRadius.sm.dp)),
                ) {
                    Box(Modifier.width(4.dp).heightIn(min = 36.dp).background(c.actionLink))
                    Column(Modifier.padding(horizontal = EstagramSpacing.s2.dp, vertical = EstagramSpacing.s1.dp)) {
                        Text("Em resposta a", color = c.textSecondary, style = MaterialTheme.typography.labelSmall)
                        Text(
                            if (m.respostaRemovida) "Mensagem apagada" else m.respostaTexto.orEmpty(),
                            color = c.textPrimary, style = MaterialTheme.typography.bodySmall, maxLines = 3,
                            fontStyle = if (m.respostaRemovida) androidx.compose.ui.text.font.FontStyle.Italic else null,
                        )
                    }
                }
            }
            if (removida) Text("Mensagem apagada", color = corTexto, fontWeight = FontWeight.Light)
            else Text(m.texto.orEmpty(), color = corTexto)
            Text(
                quando + (if (m.editadaEm != null && !removida) " · editada" else "") + (if (m.pendente) " · enviando" else "") + (if (visto) " · visto" else ""),
                color = corTexto, style = MaterialTheme.typography.labelSmall,
            )
        }
    }
    }
}

/** Preferência de "visto" e lista de pessoas bloqueadas. */
@Composable
fun TelaConfigMensagens(modelo: ConversasViewModel, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(Unit) { modelo.carregarConfiguracao() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        TopoSimples("Conversas e bloqueios", aoVoltar)
        Box(Modifier.weight(1f).fillMaxWidth()) {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
            ) {
                item {
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).semantics(mergeDescendants = true) {},
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text("Confirmar leitura (visto)", color = c.textPrimary)
                            Text("O visto só aparece se os dois deixarem ligado.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = s.confirmarLeitura, onCheckedChange = modelo::definirConfirmarLeitura)
                    }
                }
                item { Text("Pessoas bloqueadas", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.padding(top = EstagramSpacing.s3.dp).semantics { heading() }) }
                if (s.bloqueados.isEmpty()) item { Text("Você não bloqueou ninguém.", color = c.textSecondary) }
                items(s.bloqueados, key = { it.id }) { b ->
                    Row(Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(b.nome, color = c.textPrimary)
                            Text("@${b.usuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                        }
                        TextButton(onClick = { modelo.desbloquear(b) }) { Text("Desbloquear") }
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
    }
}

/** Balão de conversa: o canto superior do lado de quem fala é uma ponta (reto); os demais são curvos. */
private fun formaBalao(minha: Boolean): androidx.compose.ui.graphics.Shape {
    val r = EstagramRadius.lg.dp
    return if (minha) RoundedCornerShape(topStart = r, topEnd = 0.dp, bottomEnd = r, bottomStart = r)
    else RoundedCornerShape(topStart = 0.dp, topEnd = r, bottomEnd = r, bottomStart = r)
}
