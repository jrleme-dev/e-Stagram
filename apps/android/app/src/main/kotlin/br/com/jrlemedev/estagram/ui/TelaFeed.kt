package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.PostFeed
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Aba Início: abas Seguindo/Geral, caixa de publicar e a lista de posts (puxe para atualizar). */
@Composable
fun TelaFeed(modelo: FeedViewModel, nome: String, imagens: CarregadorImagens, aoPublicar: () -> Unit) {
    val c = LocalCores.current
    val estado by modelo.estado.collectAsState()
    val aba = estado.atual
    // O indicador de "puxar para atualizar" só aparece no gesto, não ao carregar mais posts.
    var puxando by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(aba.carregando) { if (!aba.carregando) puxando = false }
    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        PrimaryTabRow(selectedTabIndex = AbaFeed.entries.indexOf(estado.aba), containerColor = c.bgCanvas, contentColor = c.actionLink) {
            AbaFeed.entries.forEach { a ->
                Tab(
                    selected = estado.aba == a, onClick = { modelo.trocarAba(a) },
                    text = { Text(a.rotulo) },
                    selectedContentColor = c.textPrimary, unselectedContentColor = c.textSecondary,
                )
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
                else -> PullToRefreshBox(isRefreshing = puxando && aba.carregando, onRefresh = { puxando = true; modelo.atualizar() }) {
                    ListaPosts(nome, aba.posts, aba.proximo != null, aba.carregando, aba.erro, imagens, aoPublicar, modelo::carregarMais)
                }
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
    nome: String, posts: List<PostFeed>, temMais: Boolean, carregando: Boolean, erro: String?,
    imagens: CarregadorImagens, aoPublicar: () -> Unit, aoMais: () -> Unit,
) {
    val agora = Instant.now()
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        item { CaixaCompartilhar(nome, aoPublicar) }
        items(posts, key = { it.id }) { CartaoPost(it, agora, imagens) }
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
private fun CartaoPost(p: PostFeed, agora: Instant, imagens: CarregadorImagens) {
    val c = LocalCores.current
    val caminhos = p.imagens.take(4).map { it.path }
    // Carrega as imagens deste post quando o cartão aparece (a lista é preguiçosa, então só as visíveis são pedidas).
    val bitmaps by produceState<List<ImageBitmap?>>(List(caminhos.size) { null }, caminhos) {
        if (caminhos.isNotEmpty()) value = imagens.carregar(caminhos, larguraMaxPx = 1080)
    }
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            AvatarIniciais(p.autorNome, 40.dp)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                // Só o @usuário, como na web (o nome fica no perfil).
                Text("@${p.autorUsuario}", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                val cargo = p.autorCargo?.let { "$it · " }.orEmpty()
                Text(
                    cargo + Tempo.relativo(p.criadoEm, agora) + if (p.editadoEm != null) " · editado" else "",
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
        }
        // Texto do post é sempre exibido como texto puro (Compose não interpreta HTML nem links).
        if (p.texto.isNotBlank()) Text(p.texto, color = c.textPrimary, style = MaterialTheme.typography.bodyLarge)
        GradeImagens(p.imagens, bitmaps)
        Row(
            Modifier.semantics(mergeDescendants = true) { contentDescription = "${p.curtidas} curtidas e ${p.comentarios} comentários" },
            horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s5.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Contagem(if (p.euCurti) Icones.CoracaoCheio else Icones.Coracao, p.curtidas, if (p.euCurti) c.socialLike else c.textSecondary)
            Contagem(Icones.Comentario, p.comentarios, c.textSecondary)
        }
    }
}

@Composable
private fun Contagem(icone: androidx.compose.ui.graphics.vector.ImageVector, n: Int, cor: androidx.compose.ui.graphics.Color) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clearAndSetSemantics { }) {
        Icon(icone, null, tint = cor, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(EstagramSpacing.s2.dp))
        Text("$n", color = LocalCores.current.textSecondary, style = MaterialTheme.typography.bodyMedium)
    }
}
