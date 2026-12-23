package br.com.jrlemedev.estagram.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.admin.ValidacaoAdmin
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.eventos.LogicaEventos
import br.com.jrlemedev.estagram.eventos.SituacaoEvento
import br.com.jrlemedev.estagram.rede.DetalheEventoApp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant

private sealed interface JanelaEvento {
    data object Lembrete : JanelaEvento
    data object Cancelar : JanelaEvento
    data object Remover : JanelaEvento
}

/** Detalhe do evento: tudo que o banco devolve, mais lembrete, calendário do aparelho, conversa e (para quem pode) gerir. */
@Composable
fun TelaDetalheEvento(
    id: String, ehAdmin: Boolean, aoVoltar: () -> Unit, aoVerConversa: (String) -> Unit, aoMudou: () -> Unit, aoEditar: () -> Unit, aoRemovido: () -> Unit,
) {
    val fonte = LocalEventos.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    val contexto = LocalContext.current
    val escopo = rememberCoroutineScope()
    var det by remember(id) { mutableStateOf<DetalheEventoApp?>(null) }
    var erro by remember(id) { mutableStateOf<String?>(null) }
    var tentativa by remember { mutableIntStateOf(0) }
    var janela by remember { mutableStateOf<JanelaEvento?>(null) }
    var ocupado by remember { mutableStateOf(false) }
    var aviso by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(id, tentativa) {
        erro = null
        try { det = fonte.obterEvento(id) }
        catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDeEvento(e) }
    }
    val imagens = LocalImagens.current
    val capa by produceState<ImageBitmap?>(null, det?.capa?.path, imagens) {
        val caminho = det?.capa?.path
        value = if (caminho != null && imagens != null) imagens.carregar(listOf(caminho), larguraMaxPx = 1080).firstOrNull() else null
    }

    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text("Evento", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        val e = det
        when {
            e == null && erro != null -> Column(Modifier.padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text(erro!!, color = c.statusError)
                OutlinedButton(onClick = { tentativa++ }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Tentar de novo") }
            }
            e == null -> Column(Modifier.padding(EstagramSpacing.s4.dp)) { CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp) }
            else -> {
                val agora = remember(e) { Instant.now() }
                val situacao = LogicaEventos.situacao(e.estado, e.inicio, e.terminaEm, agora)
                Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s4.dp),
                    verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
                ) {
                    capa?.let {
                        Image(
                            it, e.capa?.alt ?: "Capa do evento", Modifier.fillMaxWidth().clip(RoundedCornerShape(EstagramRadius.md.dp)),
                            contentScale = ContentScale.FillWidth,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                        BlocoData(e.inicio)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(e.titulo, style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                            LogicaEventos.rotuloSituacao(situacao)?.let {
                                Text(it, style = MaterialTheme.typography.labelLarge, color = if (situacao == SituacaoEvento.CANCELADO) c.statusError else c.textSecondary)
                            }
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                        Linha(Icones.Calendario, LogicaEventos.rotuloQuando(e.inicio, e.fim, e.diaInteiro))
                        Linha(Icones.Local, e.local)
                        LogicaEventos.enderecoSeguro(e.endereco)?.let { endereco ->
                            Linha(Icones.Local, endereco, secundario = true)
                            OutlinedButton(
                                onClick = { aviso = if (abrirMapa(contexto, endereco)) null else "Não foi possível abrir um mapa neste aparelho." },
                                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                            ) { Text("Abrir no mapa") }
                        }
                        e.criadoPor?.let { Linha(Icones.Pessoa, "Organizado por ${it.nome}") }
                        if (e.totalLembretes > 0) {
                            Linha(Icones.Sino, if (e.totalLembretes == 1) "1 pessoa quer ser lembrada" else "${e.totalLembretes} pessoas querem ser lembradas")
                        }
                    }
                    // Texto do evento é sempre exibido como texto puro (Compose não interpreta HTML nem links).
                    if (e.descricao.isNotBlank()) Text(e.descricao, color = c.textPrimary, style = MaterialTheme.typography.bodyLarge)

                    if (situacao == SituacaoEvento.PROXIMO) {
                        Button(onClick = { janela = JanelaEvento.Lembrete }, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                            Icon(Icones.Sino, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                            Text(if (e.meuLembrete?.ativo == true) "Lembrete ativo · alterar" else "Lembrar-me")
                        }
                    }
                    if (situacao != SituacaoEvento.CANCELADO) {
                        OutlinedButton(
                            onClick = {
                                aviso = if (abrirNoCalendario(contexto, e)) null else "Nenhum app de calendário encontrado neste aparelho."
                            },
                            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
                        ) { Icon(Icones.Calendario, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Adicionar ao calendário") }
                    }
                    LogicaEventos.linkSeguro(e.link)?.let { link ->
                        OutlinedButton(
                            onClick = { aviso = if (abrirLink(contexto, link)) null else "Não foi possível abrir o link." },
                            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
                        ) { Text("Abrir o link do evento") }
                    }
                    e.postId?.let { post ->
                        TextButton(onClick = { aoVerConversa(post) }, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                            Icon(Icones.Comentario, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                            Text("Ver reações e comentários")
                        }
                    }
                    aviso?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall) }

                    if ((e.podeGerir && situacao != SituacaoEvento.CANCELADO) || ehAdmin) {
                        Text("Gerenciar", style = MaterialTheme.typography.titleSmall, color = c.textSecondary, modifier = Modifier.semantics { heading() })
                    }
                    if (e.podeGerir && situacao != SituacaoEvento.CANCELADO) {
                        OutlinedButton(onClick = aoEditar, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                            Icon(Icones.Lapis, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Editar evento")
                        }
                        if (situacao != SituacaoEvento.ENCERRADO) {
                            TextButton(onClick = { janela = JanelaEvento.Cancelar }, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                                Text("Cancelar o evento", color = c.statusError)
                            }
                        }
                    }
                    if (ehAdmin) {
                        TextButton(onClick = { janela = JanelaEvento.Remover }, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                            Icon(Icones.Lixeira, null, tint = c.statusError, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                            Text("Remover o evento (administração)", color = c.statusError)
                        }
                    }
                }

                when (janela) {
                    JanelaEvento.Lembrete -> DialogoLembrete(
                        eventoId = e.id, diaInteiro = e.diaInteiro, instanteVespera = e.instanteVespera, instanteNoDia = e.instanteNoDia,
                        atual = e.meuLembrete, aoFechar = { janela = null },
                        aoSalvo = { r ->
                            val novo = br.com.jrlemedev.estagram.rede.LembreteEvento(r.vespera, r.noDia).takeIf { it.ativo }
                            det = e.copy(meuLembrete = novo, totalLembretes = r.total)
                            aoMudou()
                        },
                    )
                    JanelaEvento.Cancelar -> DialogoMotivoEvento(
                        titulo = "Cancelar este evento?",
                        texto = "Quem ligou o lembrete recebe um aviso de cancelamento. O evento continua visível como cancelado por 7 dias. Não dá para desfazer.",
                        rotuloMotivo = "Motivo (opcional, aparece no aviso)", obrigatorio = false, confirmar = "Cancelar evento", ocupado = ocupado,
                        aoFechar = { janela = null },
                    ) { motivo ->
                        ocupado = true
                        escopo.launch {
                            try { fonte.cancelarEvento(e.id, motivo); janela = null; aoMudou(); tentativa++ }
                            catch (x: CancellationException) { throw x } catch (x: Exception) { aviso = mensagemDeEvento(x); janela = null }
                            ocupado = false
                        }
                    }
                    JanelaEvento.Remover -> DialogoMotivoEvento(
                        titulo = "Remover este evento?",
                        texto = "O evento e o post dele somem para todos. O motivo fica no registro de auditoria. Só administradores com 2FA.",
                        rotuloMotivo = "Motivo (de 3 a 300 caracteres)", obrigatorio = true, confirmar = "Remover", ocupado = ocupado,
                        aoFechar = { janela = null },
                    ) { motivo ->
                        ocupado = true
                        escopo.launch {
                            try { fonte.removerEvento(e.id, motivo.orEmpty()); janela = null; aoRemovido() }
                            catch (x: CancellationException) { throw x } catch (x: Exception) { aviso = mensagemDeEvento(x); janela = null }
                            ocupado = false
                        }
                    }
                    null -> Unit
                }
            }
        }
    }
}

@Composable
private fun Linha(icone: androidx.compose.ui.graphics.vector.ImageVector, texto: String, secundario: Boolean = false) {
    val c = LocalCores.current
    if (texto.isBlank()) return
    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Icon(icone, null, tint = c.textSecondary, modifier = Modifier.size(20.dp))
        Text(texto, color = if (secundario) c.textSecondary else c.textPrimary, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
    }
}

/** Motivo (opcional ou obrigatório) antes de cancelar ou remover. A validação final é do banco. */
@Composable
private fun DialogoMotivoEvento(
    titulo: String, texto: String, rotuloMotivo: String, obrigatorio: Boolean, confirmar: String, ocupado: Boolean,
    aoFechar: () -> Unit, aoConfirmar: (String?) -> Unit,
) {
    val c = LocalCores.current
    var motivo by rememberSaveable { mutableStateOf("") }
    val valido = if (obrigatorio) ValidacaoAdmin.motivoOk(motivo) else motivo.isBlank() || ValidacaoAdmin.motivoOk(motivo)
    AlertDialog(
        onDismissRequest = { if (!ocupado) aoFechar() },
        title = { Text(titulo) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text(texto, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                OutlinedTextField(
                    value = motivo, onValueChange = { motivo = it.take(300) }, label = { Text(rotuloMotivo) }, modifier = Modifier.fillMaxWidth(),
                    minLines = 2, maxLines = 4, isError = motivo.isNotBlank() && !valido, enabled = !ocupado,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { aoConfirmar(motivo.trim().ifEmpty { null }) }, enabled = valido && !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                Text(confirmar, color = c.statusError)
            }
        },
        dismissButton = { TextButton(onClick = aoFechar, enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") } },
    )
}

/** Abre o app de calendário do aparelho já com o evento preenchido. Sem permissão extra: a pessoa confirma lá. */
private fun abrirNoCalendario(contexto: android.content.Context, e: DetalheEventoApp): Boolean {
    val (inicio, fim) = LogicaEventos.intervaloParaCalendario(e.inicio, e.fim, e.diaInteiro)
    val intent = Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, inicio)
        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, fim)
        .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, e.diaInteiro)
        .putExtra(CalendarContract.Events.TITLE, e.titulo)
        .putExtra(CalendarContract.Events.EVENT_LOCATION, e.local)
        .putExtra(CalendarContract.Events.DESCRIPTION, e.descricao.take(2000))
    return try { contexto.startActivity(intent); true } catch (_: ActivityNotFoundException) { false } catch (_: SecurityException) { false }
}

/** Só https (conferido por [LogicaEventos.linkSeguro]); abre no navegador, nunca dentro do app. */
private fun abrirLink(contexto: android.content.Context, link: String): Boolean {
    if (LogicaEventos.linkSeguro(link) == null) return false
    return try { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))); true } catch (_: ActivityNotFoundException) { false }
}

/** Abre o app de mapas da pessoa com a busca pelo endereço (`geo:`); sem app que aceite, abre a busca no navegador (https). */
private fun abrirMapa(contexto: android.content.Context, endereco: String): Boolean {
    val texto = LogicaEventos.enderecoSeguro(endereco) ?: return false
    for (uri in listOf(LogicaEventos.uriGeo(texto), LogicaEventos.linkMapa(texto))) {
        try { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(uri))); return true } catch (_: ActivityNotFoundException) { }
    }
    return false
}
