package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.sessao.Validacao

/** Qual janela está aberta sobre um post. O estado vive aqui, não no ViewModel: some ao girar a tela, sem efeito colateral. */
sealed interface DialogoPost {
    data class Editar(val post: PostFeed) : DialogoPost
    data class Excluir(val post: PostFeed) : DialogoPost
    data class Denunciar(val post: PostFeed) : DialogoPost
    data class LembrarEvento(val post: PostFeed) : DialogoPost
}

/** Liga os cartões de post aos ViewModels e abre as janelas de editar, excluir e denunciar. */
@Composable
fun rememberAcoesDoPost(feed: FeedViewModel, aoAbrir: (PostFeed) -> Unit, aoAbrirAutor: (PostFeed) -> Unit = {}, aoExcluido: () -> Unit = {}, aoAbrirEvento: (String) -> Unit = {}): Pair<AcoesCartao, @Composable () -> Unit> {
    var dialogo by remember { mutableStateOf<DialogoPost?>(null) }
    val acoes = AcoesCartao(
        aoCurtir = { feed.alternarCurtida(it.id) },
        aoReagir = { p, r -> feed.reagir(p.id, r) },
        aoCurtirSe = { feed.curtirSe(it.id) },
        aoAbrir = aoAbrir,
        aoEditar = { dialogo = DialogoPost.Editar(it) },
        aoExcluir = { dialogo = DialogoPost.Excluir(it) },
        aoDenunciar = { dialogo = DialogoPost.Denunciar(it) },
        aoAbrirAutor = aoAbrirAutor,
        aoVotar = { p, opcao, fim -> feed.votarEnquete(p.id, opcao, fim) },
        aoAbrirEvento = aoAbrirEvento,
        aoLembrarEvento = { dialogo = DialogoPost.LembrarEvento(it) },
    )
    val janelas: @Composable () -> Unit = {
        when (val d = dialogo) {
            is DialogoPost.Editar -> DialogoEditar(d.post.texto, d.post.tema, aceitaTema = d.post.enquete == null && d.post.evento == null && d.post.agenda == null && d.post.aniversario == null, aoFechar = { dialogo = null }) { novo, tema, mudou ->
                feed.editarPost(d.post.id, novo, tema, mudou) { dialogo = null }
            }
            is DialogoPost.Excluir -> DialogoConfirmar(
                "Excluir este post?", "Ele some do feed e do seu perfil. Não dá para desfazer.", "Excluir", { dialogo = null },
            ) { feed.excluirPost(d.post.id) { dialogo = null; aoExcluido() } }
            is DialogoPost.Denunciar -> DialogoDenunciar("Denunciar este post", { dialogo = null }) { motivo, detalhe ->
                feed.denunciar("post", d.post.id, motivo, detalhe) { dialogo = null }
            }
            is DialogoPost.LembrarEvento -> d.post.evento?.let { ev ->
                DialogoLembrete(
                    eventoId = ev.id, diaInteiro = ev.diaInteiro, instanteVespera = ev.instanteVespera, instanteNoDia = ev.instanteNoDia,
                    atual = ev.meuLembrete, aoFechar = { dialogo = null },
                    aoSalvo = { r -> feed.atualizarLembreteEvento(ev.id, r.vespera, r.noDia) },
                )
            } ?: run { dialogo = null }
            null -> Unit
        }
    }
    return acoes to janelas
}

@Composable
fun DialogoConfirmar(titulo: String, texto: String, confirmar: String, aoFechar: () -> Unit, aoConfirmar: () -> Unit) {
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text(titulo) },
        text = { Text(texto) },
        confirmButton = { TextButton(onClick = aoConfirmar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text(confirmar, color = LocalCores.current.statusError) } },
        dismissButton = { TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
    )
}

@Composable
private fun DialogoEditar(textoAtual: String, temaAtual: String?, aceitaTema: Boolean, aoFechar: () -> Unit, aoSalvar: (String, String?, Boolean) -> Unit) {
    var texto by rememberSaveable { mutableStateOf(textoAtual) }
    // Tema desconhecido (de uma versão mais nova) conta como "nenhum" aqui; só se manda tema se a pessoa mexeu.
    val temaInicial = temaAtual?.takeIf { br.com.jrlemedev.estagram.design.EstagramTemasPost.porId(it) != null }
    var tema by rememberSaveable { mutableStateOf(temaInicial) }
    val pontos = Validacao.pontos(texto)
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text("Editar post") },
        text = {
            Column(Modifier.verticalScroll(androidx.compose.foundation.rememberScrollState()), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text("Você pode editar até 30 minutos depois de publicar.", style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary)
                OutlinedTextField(
                    value = texto, onValueChange = { texto = it.take(400) }, modifier = Modifier.fillMaxWidth(), minLines = 3, maxLines = 8,
                    isError = pontos > 280, label = { Text("Texto") },
                    supportingText = { Text("$pontos/280") },
                )
                if (aceitaTema) SeletorTemaPost(tema, true, { tema = it })
            }
        },
        confirmButton = { TextButton(onClick = { aoSalvar(texto, tema, aceitaTema && tema != temaInicial) }, enabled = pontos <= 280, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Salvar") } },
        dismissButton = { TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
    )
}

/** Escolha de motivo + detalhe opcional (até 300 caracteres). Serve para post e para comentário. */
@Composable
fun DialogoDenunciar(titulo: String, aoFechar: () -> Unit, aoEnviar: (MotivoDenuncia, String?) -> Unit) {
    val c = LocalCores.current
    var motivo by rememberSaveable { mutableStateOf(MotivoDenuncia.SPAM) }
    var detalhe by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text(titulo) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Column(Modifier.selectableGroup()) {
                    MotivoDenuncia.entries.forEach { m ->
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                                .selectable(selected = motivo == m, role = Role.RadioButton, onClick = { motivo = m }),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = motivo == m, onClick = null)
                            Text(m.rotulo, color = c.textPrimary, modifier = Modifier.padding(start = EstagramSpacing.s2.dp))
                        }
                    }
                }
                OutlinedTextField(
                    value = detalhe, onValueChange = { detalhe = it.take(300) }, modifier = Modifier.fillMaxWidth(), minLines = 2, maxLines = 4,
                    label = { Text("Detalhe (opcional)") }, supportingText = { Text("${Validacao.pontos(detalhe)}/300") },
                )
            }
        },
        confirmButton = { TextButton(onClick = { aoEnviar(motivo, detalhe) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Enviar denúncia") } },
        dismissButton = { TextButton(onClick = aoFechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
    )
}
