package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.sessao.Validacao
import java.time.Instant

/** Tela de um post: o post, os comentários (um nível) e a caixa para comentar. */
@Composable
fun TelaPost(post: PostFeed, feed: FeedViewModel, modelo: PostViewModel, imagens: CarregadorImagens, aoAbrirEvento: (String) -> Unit = {}, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val estado by modelo.estado.collectAsState()
    val (acoes, janelas) = rememberAcoesDoPost(feed, aoAbrir = {}, aoExcluido = aoVoltar, aoAbrirEvento = aoAbrirEvento)
    var comentarioParaExcluir by remember { mutableStateOf<ComentarioApp?>(null) }
    var comentarioParaDenunciar by remember { mutableStateOf<ComentarioApp?>(null) }
    var comentarioParaEditar by remember { mutableStateOf<ComentarioApp?>(null) }
    var texto by rememberSaveable { mutableStateOf("") }
    var respondendo by remember { mutableStateOf<ComentarioApp?>(null) }
    var figurinha by remember { mutableStateOf<br.com.jrlemedev.estagram.rede.FigurinhaApp?>(null) }
    var escolhendoFigurinha by remember { mutableStateOf(false) }
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(estado.aviso) { estado.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val agora = Instant.now()

    Column(Modifier.fillMaxSize().background(c.bgCanvas).imePadding()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar ao feed", onClick = aoVoltar),
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
            Text("Post", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
            ) {
                item { CartaoPost(post, agora, imagens, acoes, abrirAoToque = false) }
                item { Text("Comentários", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() }) }
                if (estado.comentarios.isEmpty() && estado.carregouUmaVez && estado.erro == null) {
                    item { Text("Ainda não há comentários. Seja a primeira pessoa.", color = c.textSecondary) }
                }
                estado.comentarios.forEach { cm ->
                    item(key = cm.id) {
                        LinhaComentario(
                            cm, agora, aoExcluir = { comentarioParaExcluir = cm }, aoDenunciar = { comentarioParaDenunciar = cm }, aoEditar = { comentarioParaEditar = cm },
                            aoResponder = { respondendo = cm },
                            aoAlternarReacao = { modelo.alternarReacaoComentario(cm.id, cm.resumo.minha) },
                            aoEscolherReacao = { modelo.reagirComentario(cm.id, it, cm.resumo.minha) },
                            respostasRotulo = if (cm.respostas > 0) {
                                val aberto = cm.id in estado.abertos
                                (if (aberto) "Ocultar respostas" else if (cm.respostas == 1) "Ver 1 resposta" else "Ver ${cm.respostas} respostas")
                            } else null,
                            aoAlternarRespostas = { modelo.alternarRespostas(cm.id) }, imagens = imagens,
                        )
                    }
                    if (cm.id in estado.abertos) {
                        items(estado.respostas[cm.id].orEmpty(), key = { it.id }) { r ->
                            Box(Modifier.padding(start = EstagramSpacing.s5.dp)) {
                                LinhaComentario(
                                    r, agora, aoExcluir = { comentarioParaExcluir = r }, aoDenunciar = { comentarioParaDenunciar = r }, aoEditar = { comentarioParaEditar = r },
                                    aoResponder = { respondendo = r },
                                    aoAlternarReacao = { modelo.alternarReacaoComentario(r.id, r.resumo.minha) },
                                    aoEscolherReacao = { modelo.reagirComentario(r.id, it, r.resumo.minha) },
                                    respostasRotulo = null, aoAlternarRespostas = {}, imagens = imagens,
                                )
                            }
                        }
                        item(key = "mais-${cm.id}") {
                            when {
                                cm.id in estado.carregandoRespostas -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s2.dp), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                                }
                                estado.respostasProximo[cm.id] != null -> TextButton(
                                    onClick = { modelo.maisRespostas(cm.id) }, modifier = Modifier.padding(start = EstagramSpacing.s5.dp),
                                ) { Text("Ver mais respostas") }
                                else -> Unit
                            }
                        }
                    }
                }
                item {
                    when {
                        estado.carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                        estado.erro != null -> Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Text(estado.erro!!, color = c.textSecondary)
                            Button(onClick = modelo::atualizar) { Text("Tentar de novo") }
                        }
                        estado.proximo != null -> TextButton(onClick = modelo::carregarMais, modifier = Modifier.fillMaxWidth()) { Text("Ver mais comentários") }
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
        CaixaComentar(
            texto, { texto = it; modelo.sugerirMencao(it) }, estado.enviando, respondendo, { respondendo = null },
            sugestoes = estado.sugestoes, aoEscolherSugestao = { texto = modelo.aplicarSugestao(texto, it) },
            figurinha = figurinha, imagens = imagens, aoEscolherFigurinha = { escolhendoFigurinha = true }, aoRemoverFigurinha = { figurinha = null },
        ) {
            modelo.comentar(texto, respondendo, figurinha) { texto = ""; respondendo = null; figurinha = null }
        }
    }
    janelas()
    if (escolhendoFigurinha) {
        SeletorFigurinhas(modelo, imagens, aoEscolher = { figurinha = it; escolhendoFigurinha = false }, aoFechar = { escolhendoFigurinha = false })
    }
    comentarioParaExcluir?.let { cm ->
        DialogoConfirmar("Excluir este comentário?", "Não dá para desfazer.", "Excluir", { comentarioParaExcluir = null }) {
            modelo.apagar(cm.id); comentarioParaExcluir = null
        }
    }
    comentarioParaEditar?.let { cm ->
        DialogoEditarComentario(cm.texto, { comentarioParaEditar = null }) { novo -> modelo.editar(cm.id, novo) { comentarioParaEditar = null } }
    }
    comentarioParaDenunciar?.let { cm ->
        DialogoDenunciar("Denunciar este comentário", { comentarioParaDenunciar = null }) { motivo, detalhe ->
            modelo.denunciarComentario(cm.id, motivo, detalhe) { comentarioParaDenunciar = null }
        }
    }
}

@Composable
private fun LinhaComentario(
    cm: ComentarioApp, agora: Instant, aoExcluir: () -> Unit, aoDenunciar: () -> Unit, aoEditar: () -> Unit,
    aoResponder: () -> Unit, aoAlternarReacao: () -> Unit, aoEscolherReacao: (br.com.jrlemedev.estagram.rede.Reacao) -> Unit,
    respostasRotulo: String?, aoAlternarRespostas: () -> Unit, imagens: CarregadorImagens,
) {
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.Top,
    ) {
        AvatarIniciais(cm.autorNome, 32.dp, cm.autorId)
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
            Text("@${cm.autorUsuario} · ${Tempo.relativo(cm.criadoEm, agora)}${if (cm.editadoEm != null) " · editado" else ""}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            // Texto de comentário é sempre texto puro.
            if (cm.texto.isNotEmpty()) TextoComMencoes(cm.texto, c.textPrimary, MaterialTheme.typography.bodyMedium)
            if (cm.figurinhaId != null) {
                if (cm.figurinhaPath != null) ImagemFigurinha(cm.figurinhaPath, cm.figurinhaAnimada == true, imagens, 128.dp, somPath = cm.figurinhaSomPath)
                else Text("Figurinha removida", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                BotaoReacao(resumo = cm.resumo, aoAlternar = aoAlternarReacao, aoEscolher = aoEscolherReacao, alvo = "comentario" to cm.id)
                TextButton(onClick = aoResponder, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Responder") }
                if (cm.ehMeu) {
                    // Só esconde o botão depois da janela; quem garante o prazo é o banco.
                    if (podeEditar(cm.criadoEm, agora)) {
                        TextButton(onClick = aoEditar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Editar") }
                    }
                    TextButton(onClick = aoExcluir, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Excluir", color = c.statusError) }
                } else {
                    TextButton(onClick = aoDenunciar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Denunciar", color = c.textSecondary) }
                }
            }
            if (respostasRotulo != null) {
                TextButton(onClick = aoAlternarRespostas, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text(respostasRotulo, color = c.actionLink) }
            }
        }
    }
}

@Composable
private fun CaixaComentar(
    texto: String, aoMudar: (String) -> Unit, enviando: Boolean, respondendo: ComentarioApp?, aoCancelarResposta: () -> Unit,
    figurinha: br.com.jrlemedev.estagram.rede.FigurinhaApp?, imagens: CarregadorImagens, aoEscolherFigurinha: () -> Unit, aoRemoverFigurinha: () -> Unit,
    sugestoes: List<br.com.jrlemedev.estagram.rede.SugestaoMencao>, aoEscolherSugestao: (String) -> Unit,
    aoEnviar: () -> Unit,
) {
    val c = LocalCores.current
    val pontos = Validacao.pontos(texto)
    Column(Modifier.fillMaxWidth().background(c.bgSurface)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.borderSubtle))
        if (respondendo != null) {
            Row(Modifier.fillMaxWidth().padding(start = EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Respondendo a @${respondendo.autorUsuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                TextButton(onClick = aoCancelarResposta, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") }
            }
        }
        if (sugestoes.isNotEmpty()) {
            androidx.compose.foundation.layout.FlowRow(
                Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s3.dp),
                horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
            ) {
                sugestoes.forEach { m ->
                    androidx.compose.material3.OutlinedButton(onClick = { aoEscolherSugestao(m.usuario) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                        Text("@${m.usuario}")
                    }
                }
            }
        }
        if (figurinha != null) {
            Row(Modifier.fillMaxWidth().padding(start = EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
                ImagemFigurinha(figurinha.path, figurinha.animada, imagens, 72.dp, somPath = figurinha.somPath)
                TextButton(onClick = aoRemoverFigurinha, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Remover figurinha") }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp),
            verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            Column {
                BotaoEmoji(aoEscolher = { aoMudar(ListaEmoji.acrescentar(texto, it, 600)) }, enabled = !enviando)
                TextButton(onClick = aoEscolherFigurinha, enabled = !enviando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Figurinha") }
            }
            OutlinedTextField(
                value = texto, onValueChange = { aoMudar(it.take(600)) }, modifier = Modifier.weight(1f),
                placeholder = { Text(if (respondendo != null) "Escreva uma resposta (@ marca alguém)" else "Escreva um comentário (@ marca alguém)") }, maxLines = 4,
                isError = pontos > 500, supportingText = { Text("$pontos/500") },
            )
            BotaoCarregando(
                "Enviar", "Enviando", enviando, enabled = (texto.isNotBlank() || figurinha != null) && pontos <= 500,
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
            ) { aoEnviar() }
        }
    }
}

/** Editar o texto de um comentário meu (até 500 caracteres, nos primeiros 30 minutos). */
@Composable
private fun DialogoEditarComentario(textoAtual: String, aoFechar: () -> Unit, aoSalvar: (String) -> Unit) {
    var texto by rememberSaveable { mutableStateOf(textoAtual) }
    val pontos = Validacao.pontos(texto)
    androidx.compose.material3.AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text("Editar comentário") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text("Você pode editar até 30 minutos depois de comentar.", style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary)
                OutlinedTextField(
                    value = texto, onValueChange = { texto = it.take(600) }, modifier = Modifier.fillMaxWidth(), minLines = 3, maxLines = 8,
                    isError = pontos > 500, label = { Text("Texto") }, supportingText = { Text("$pontos/500") },
                )
            }
        },
        confirmButton = { TextButton(onClick = { aoSalvar(texto) }, enabled = pontos <= 500, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Salvar") } },
        dismissButton = { TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
    )
}
