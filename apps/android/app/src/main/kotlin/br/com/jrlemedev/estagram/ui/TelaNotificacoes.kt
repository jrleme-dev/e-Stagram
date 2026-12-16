package br.com.jrlemedev.estagram.ui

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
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
import br.com.jrlemedev.estagram.notificacoes.DestinoNotificacao
import br.com.jrlemedev.estagram.notificacoes.NotificacoesViewModel
import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import java.time.Instant

@Composable
fun TelaNotificacoes(modelo: NotificacoesViewModel, aoAbrir: (DestinoNotificacao) -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(Unit) { modelo.atualizar() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val agora = Instant.now()
    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
            verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Notificações", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
                    if (s.naoLidas > 0) {
                        OutlinedButton(onClick = modelo::marcarTodasLidas, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Marcar tudo como lido") }
                    }
                }
            }
            items(s.itens, key = { it.id }) { n -> ItemNotificacao(n, agora) { aoAbrir(TextoNotificacao.montar(n).destino) } }
            item {
                when {
                    s.carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    s.erro != null -> Column(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(s.erro!!, color = c.textSecondary)
                        Button(onClick = modelo::atualizar) { Text("Tentar de novo") }
                    }
                    s.proximo != null -> TextButton(onClick = modelo::carregarMais, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
                    s.carregouUmaVez && s.itens.isEmpty() -> Text("Nada por aqui ainda. Quando alguém seguir, curtir ou comentar, você vê aqui.", color = c.textSecondary)
                }
            }
        }
        SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun ItemNotificacao(n: NotificacaoApp, agora: Instant, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    val r = TextoNotificacao.montar(n)
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    val quando = Tempo.relativo(n.criadoEm, agora)
    val clicavel = r.destino != DestinoNotificacao.Nenhum
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, forma)
            .then(if (clicavel) Modifier.clickable(role = Role.Button, onClickLabel = "Abrir", onClick = aoAbrir) else Modifier)
            .heightIn(min = EstagramBrand.targetDp.dp).padding(EstagramSpacing.s3.dp)
            .semantics(mergeDescendants = true) { contentDescription = (if (n.lida) "" else "Nova. ") + r.frase + ". " + quando },
        verticalAlignment = Alignment.Top,
    ) {
        Box(Modifier.padding(top = 6.dp).size(8.dp).background(if (n.lida) c.bgSurface else c.actionPrimary, CircleShape))
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
            Text(r.frase, color = c.textPrimary, fontWeight = if (n.lida) FontWeight.Normal else FontWeight.SemiBold)
            // Trecho do post/comentário: texto puro.
            r.trecho?.let { Text(it, color = c.textSecondary, style = MaterialTheme.typography.bodySmall, maxLines = 2) }
            Text(quando, color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
    }
}
