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
fun TelaPost(post: PostFeed, feed: FeedViewModel, modelo: PostViewModel, imagens: CarregadorImagens, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val estado by modelo.estado.collectAsState()
    val (acoes, janelas) = rememberAcoesDoPost(feed, aoAbrir = {}, aoExcluido = aoVoltar)
    var comentarioParaExcluir by remember { mutableStateOf<ComentarioApp?>(null) }
    var comentarioParaDenunciar by remember { mutableStateOf<ComentarioApp?>(null) }
    var texto by rememberSaveable { mutableStateOf("") }
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(estado.aviso) { estado.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val agora = Instant.now()

    Column(Modifier.fillMaxSize().background(c.bgCanvas).imePadding()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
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
                items(estado.comentarios, key = { it.id }) { cm ->
                    LinhaComentario(cm, agora, aoExcluir = { comentarioParaExcluir = cm }, aoDenunciar = { comentarioParaDenunciar = cm })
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
        CaixaComentar(texto, { texto = it }, estado.enviando) { modelo.comentar(texto) { texto = "" } }
    }
    janelas()
    comentarioParaExcluir?.let { cm ->
        DialogoConfirmar("Excluir este comentário?", "Não dá para desfazer.", "Excluir", { comentarioParaExcluir = null }) {
            modelo.apagar(cm.id); comentarioParaExcluir = null
        }
    }
    comentarioParaDenunciar?.let { cm ->
        DialogoDenunciar("Denunciar este comentário", { comentarioParaDenunciar = null }) { motivo, detalhe ->
            modelo.denunciarComentario(cm.id, motivo, detalhe) { comentarioParaDenunciar = null }
        }
    }
}

@Composable
private fun LinhaComentario(cm: ComentarioApp, agora: Instant, aoExcluir: () -> Unit, aoDenunciar: () -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.Top,
    ) {
        AvatarIniciais(cm.autorNome, 32.dp)
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
            Text("@${cm.autorUsuario} · ${Tempo.relativo(cm.criadoEm, agora)}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            // Texto de comentário é sempre texto puro.
            Text(cm.texto, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
            if (cm.ehMeu) {
                TextButton(onClick = aoExcluir, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Excluir", color = c.statusError) }
            } else {
                TextButton(onClick = aoDenunciar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Denunciar", color = c.textSecondary) }
            }
        }
    }
}

@Composable
private fun CaixaComentar(texto: String, aoMudar: (String) -> Unit, enviando: Boolean, aoEnviar: () -> Unit) {
    val c = LocalCores.current
    val pontos = Validacao.pontos(texto)
    Column(Modifier.fillMaxWidth().background(c.bgSurface)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.borderSubtle))
        Row(
            Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp),
            verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            OutlinedTextField(
                value = texto, onValueChange = { aoMudar(it.take(600)) }, modifier = Modifier.weight(1f),
                placeholder = { Text("Escreva um comentário") }, maxLines = 4,
                isError = pontos > 500, supportingText = { Text("$pontos/500") },
            )
            Button(
                onClick = aoEnviar, enabled = !enviando && texto.isNotBlank() && pontos <= 500,
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
            ) { Text(if (enviando) "Enviando" else "Enviar") }
        }
    }
}
