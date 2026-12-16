package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.PostFeed
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion

@Composable
fun TelaFeed(modelo: FeedViewModel, usuario: String, aoSair: () -> Unit, aoVerBoasVindas: () -> Unit) {
    val c = LocalCores.current
    val estado by modelo.estado.collectAsState()
    val aba = estado.atual
    Column(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("e-Stagram", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.weight(1f))
            TextButton(onClick = aoVerBoasVindas) { Text("Ajuda") }
            TextButton(onClick = aoSair) { Text("Sair (@$usuario)") }
        }
        PrimaryTabRow(selectedTabIndex = AbaFeed.entries.indexOf(estado.aba), containerColor = c.bgCanvas) {
            AbaFeed.entries.forEach { a ->
                Tab(selected = estado.aba == a, onClick = { modelo.trocarAba(a) }, text = { Text(a.rotulo) })
            }
        }
        if (aba.offline) AvisoOffline(aba.salvoEmMs, aba.carregando, modelo::atualizar)
        Box(Modifier.fillMaxSize()) {
            when {
                aba.posts.isEmpty() && aba.carregando -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                aba.posts.isEmpty() && aba.erro != null -> Estado(aba.erro, "Tentar de novo", modelo::atualizar)
                aba.posts.isEmpty() && aba.carregouUmaVez -> Estado(
                    if (estado.aba == AbaFeed.SEGUINDO) "Você ainda não segue ninguém, ou ninguém postou. Veja a aba Geral." else "Ainda não há posts.",
                    "Atualizar", modelo::atualizar,
                )
                else -> ListaPosts(aba.posts, aba.proximo != null, aba.carregando, aba.erro, modelo::carregarMais, modelo::atualizar)
            }
        }
    }
}

private val FORMATO_SALVO: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM 'às' HH:mm")

@Composable
private fun AvisoOffline(salvoEmMs: Long?, carregando: Boolean, aoTentar: () -> Unit) {
    val c = LocalCores.current
    val quando = salvoEmMs?.let { FORMATO_SALVO.format(Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault())) }
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface).padding(horizontal = EstagramSpacing.s4.dp, vertical = EstagramSpacing.s2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        // liveRegion: o leitor de tela avisa que a tela agora mostra posts salvos.
        Text(
            "Sem conexão. Mostrando posts salvos" + (quando?.let { " em $it" } ?: "") + ".",
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
            modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
        )
        TextButton(onClick = aoTentar, enabled = !carregando) { Text("Tentar de novo") }
    }
}

@Composable
private fun Estado(texto: String, acao: String, aoAcao: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(texto, color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        Button(onClick = aoAcao) { Text(acao) }
    }
}

@Composable
private fun ListaPosts(
    posts: List<PostFeed>, temMais: Boolean, carregando: Boolean, erro: String?, aoMais: () -> Unit, aoAtualizar: () -> Unit,
) {
    val agora = Instant.now()
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        item { TextButton(onClick = aoAtualizar, enabled = !carregando) { Text("Atualizar") } }
        items(posts, key = { it.id }) { CartaoPost(it, agora) }
        item {
            when {
                carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                erro != null -> Estado(erro, "Tentar de novo", aoMais)
                temMais -> TextButton(onClick = aoMais, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
            }
        }
    }
}

@Composable
private fun CartaoPost(p: PostFeed, agora: Instant) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramSpacing.s3.dp)).padding(EstagramSpacing.s4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(p.autorNome, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
            Spacer(Modifier.padding(horizontal = EstagramSpacing.s1.dp))
            Text("@${p.autorUsuario}", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
            Spacer(Modifier.weight(1f))
            Text(Tempo.relativo(p.criadoEm, agora), style = MaterialTheme.typography.bodySmall, color = c.textMuted)
        }
        p.autorCargo?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
        Spacer(Modifier.height(EstagramSpacing.s2.dp))
        // Texto do post é sempre exibido como texto puro (Compose não interpreta HTML nem links).
        Text(p.texto, color = c.textPrimary)
        if (p.imagens.isNotEmpty()) {
            Spacer(Modifier.height(EstagramSpacing.s2.dp))
            Text(
                if (p.imagens.size == 1) "1 imagem (veja na versão web)" else "${p.imagens.size} imagens (veja na versão web)",
                style = MaterialTheme.typography.bodySmall, color = c.textMuted,
            )
        }
        Spacer(Modifier.height(EstagramSpacing.s2.dp))
        Text(
            "${p.curtidas} curtidas · ${p.comentarios} comentários" + if (p.editadoEm != null) " · editado" else "",
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
            modifier = Modifier.semantics { contentDescription = "${p.curtidas} curtidas e ${p.comentarios} comentários" },
        )
    }
}
