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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.pessoas.PerfilViewModel
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.PerfilCompleto
import br.com.jrlemedev.estagram.rede.TipoLista
import java.time.Instant

/**
 * Perfil de uma pessoa: dados, números, seguir e os posts dela (com as mesmas ações do feed).
 * [aoVoltar] é nulo no perfil da aba Perfil (a própria pessoa), onde [rodape] traz Ajuda e Desconectar.
 */
@Composable
fun TelaPerfil(
    modelo: PerfilViewModel, feed: FeedViewModel, imagens: CarregadorImagens, acoes: AcoesCartao,
    aoLista: (TipoLista, PerfilCompleto) -> Unit, aoVoltar: (() -> Unit)?, rodape: (@Composable () -> Unit)? = null,
    aoMensagem: ((PerfilCompleto) -> Unit)? = null, aoBloquear: ((PerfilCompleto, () -> Unit) -> Unit)? = null,
) {
    val c = LocalCores.current
    if (aoVoltar != null) BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val ef by feed.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val perfilId = s.perfil?.perfil?.id
    LaunchedEffect(perfilId) { if (perfilId != null) feed.abrirAutor(perfilId) }
    val agora = Instant.now()
    var confirmaBloqueio by remember { mutableStateOf(false) }
    val pBloqueio = s.perfil
    if (confirmaBloqueio && pBloqueio != null && aoBloquear != null) AlertDialog(
        onDismissRequest = { confirmaBloqueio = false },
        title = { Text("Bloquear @${pBloqueio.perfil.usuario}?") },
        text = { Text("Vocês deixam de se seguir, e nenhum dos dois consegue mandar mensagem, seguir ou marcar o outro. Dá para desbloquear em Mensagens, nas preferências.") },
        confirmButton = { TextButton(onClick = { confirmaBloqueio = false; aoBloquear(pBloqueio) { modelo.carregar() } }) { Text("Bloquear", color = c.statusError) } },
        dismissButton = { TextButton(onClick = { confirmaBloqueio = false }) { Text("Cancelar") } },
    )

    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        if (aoVoltar != null) {
            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
                Text("Perfil", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                s.carregando && s.perfil == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                s.naoEncontrado -> Mensagem("Este perfil não está disponível.", null, {})
                s.perfil == null -> Mensagem(s.erro ?: "Não foi possível carregar o perfil.", "Tentar de novo", modelo::carregar)
                else -> {
                    val p = s.perfil!!
                    val autor = ef.autor
                    LazyColumn(
                        Modifier.fillMaxSize(),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(EstagramSpacing.s3.dp),
                        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
                    ) {
                        item { Cabecalho(p, aoSeguir = modelo::alternarSeguir, aoLista = { aoLista(it, p) }, aoMensagem = aoMensagem?.let { f -> { f(p) } }, aoBloquear = if (aoBloquear != null) ({ confirmaBloqueio = true }) else null) }
                        if (rodape != null) item { rodape() }
                        item { Text("Publicações", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() }) }
                        items(autor.posts, key = { it.id }) { CartaoPost(it, agora, imagens, acoes) }
                        item {
                            when {
                                autor.carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                                autor.erro != null -> Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(autor.erro, color = c.textSecondary)
                                    Button(onClick = feed::recarregarAutor) { Text("Tentar de novo") }
                                }
                                autor.proximo != null -> TextButton(onClick = feed::maisDoAutor, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
                                autor.carregouUmaVez && autor.posts.isEmpty() -> Text("Ainda não há publicações.", color = c.textSecondary)
                            }
                        }
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
    }
}

@Composable
private fun Cabecalho(p: PerfilCompleto, aoSeguir: () -> Unit, aoLista: (TipoLista) -> Unit, aoMensagem: (() -> Unit)?, aoBloquear: (() -> Unit)?) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        AvatarIniciais(p.perfil.nome, 80.dp, p.perfil.id)
        Text(p.perfil.nome, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        Text("@${p.perfil.usuario}", color = c.textSecondary)
        val detalhe = listOfNotNull(p.perfil.cargo?.takeIf { it.isNotBlank() }, p.perfil.setor?.takeIf { it.isNotBlank() }).joinToString(" · ")
        if (detalhe.isNotEmpty()) Text(detalhe, color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        // Texto puro: a bio nunca é interpretada como HTML nem como link.
        if (p.perfil.bio.isNotBlank()) Text(p.perfil.bio, color = c.textPrimary)
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp)) {
            Contador(p.seguidores, "seguidores") { aoLista(TipoLista.SEGUIDORES) }
            Contador(p.seguindo, "seguindo") { aoLista(TipoLista.SEGUINDO) }
        }
        if (!p.ehEu) BotaoSeguir(p.euSigo, p.perfil.usuario, aoSeguir)
        // Só quem se segue mutuamente pode trocar mensagens (o banco confere de novo ao abrir).
        if (!p.ehEu && p.euSigo && p.meSegue && aoMensagem != null) {
            OutlinedButton(onClick = aoMensagem, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Mensagem") }
        }
        if (!p.ehEu && aoBloquear != null) TextButton(onClick = aoBloquear, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Bloquear", color = c.statusError) }
        Spacer(Modifier.size(EstagramSpacing.s1.dp))
    }
}

@Composable
private fun Contador(valor: Int, rotulo: String, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Column(
        Modifier.heightIn(min = EstagramBrand.targetDp.dp)
            .clickable(role = Role.Button, onClickLabel = "Ver lista de $rotulo", onClick = aoClicar).padding(horizontal = EstagramSpacing.s2.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text("$valor", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
        Text(rotulo, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
    }
}

@Composable
private fun Mensagem(texto: String, acao: String?, aoAcao: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(texto, color = LocalCores.current.textSecondary)
        if (acao != null) { Spacer(Modifier.size(EstagramSpacing.s4.dp)); Button(onClick = aoAcao) { Text(acao) } }
    }
}
