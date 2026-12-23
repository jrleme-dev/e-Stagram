package br.com.jrlemedev.estagram.ui

import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.eventos.ErrosEvento
import br.com.jrlemedev.estagram.eventos.LogicaEventos
import br.com.jrlemedev.estagram.eventos.ResultadoFormEvento
import br.com.jrlemedev.estagram.eventos.TextosEvento
import br.com.jrlemedev.estagram.imagem.PerfilImagem
import br.com.jrlemedev.estagram.imagem.ProcessadorImagemAndroid
import br.com.jrlemedev.estagram.rede.DetalheEventoApp
import br.com.jrlemedev.estagram.rede.ImagemParaPublicar
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.sessao.Validacao
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant

/**
 * Criar ou editar um evento (todo membro ativo; o banco confere de novo e aplica os limites). Datas e horas no horário de Brasília,
 * digitadas como dd/mm/aaaa e hh:mm. A capa passa pelo mesmo processamento das fotos de post (WebP, até 1600 px, sem EXIF).
 */
@Composable
fun TelaFormEvento(idEditar: String?, aoVoltar: () -> Unit, aoSalvo: (String) -> Unit) {
    val fonte = LocalEventos.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    val contexto = LocalContext.current
    val escopo = rememberCoroutineScope()
    val imagens = LocalImagens.current

    var carregando by remember { mutableStateOf(idEditar != null) }
    var erroCarga by remember { mutableStateOf<String?>(null) }
    var original by remember { mutableStateOf<DetalheEventoApp?>(null) }

    var titulo by rememberSaveable { mutableStateOf("") }
    var descricao by rememberSaveable { mutableStateOf("") }
    var diaInteiro by rememberSaveable { mutableStateOf(false) }
    var dataInicio by rememberSaveable { mutableStateOf("") }
    var horaInicio by rememberSaveable { mutableStateOf("") }
    var dataFim by rememberSaveable { mutableStateOf("") }
    var horaFim by rememberSaveable { mutableStateOf("") }
    var local by rememberSaveable { mutableStateOf("") }
    var link by rememberSaveable { mutableStateOf("") }
    var endereco by rememberSaveable { mutableStateOf("") }
    var capaAlt by rememberSaveable { mutableStateOf("") }
    var removerCapa by rememberSaveable { mutableStateOf(false) }
    var capaNova by remember { mutableStateOf<ImagemPreparada?>(null) }
    var erros by remember { mutableStateOf(ErrosEvento()) }
    var aviso by remember { mutableStateOf<String?>(null) }
    var ocupado by remember { mutableStateOf(false) }

    // Edição: preenche os campos uma vez com o que o banco devolve.
    LaunchedEffect(idEditar) {
        if (idEditar == null) return@LaunchedEffect
        try {
            val e = fonte.obterEvento(idEditar)
            original = e
            titulo = e.titulo; descricao = e.descricao; diaInteiro = e.diaInteiro; local = e.local; link = e.link.orEmpty(); endereco = e.endereco.orEmpty()
            capaAlt = e.capa?.alt.orEmpty()
            val (di, hi) = LogicaEventos.partesDe(e.inicio)
            dataInicio = LogicaEventos.textoData(di)
            horaInicio = if (e.diaInteiro) "" else LogicaEventos.textoHora(hi)
            e.fim?.let { f ->
                val (df, hf) = LogicaEventos.partesDe(f)
                // Sem data final quando o término é no mesmo dia (o formulário assume o dia do início).
                dataFim = if (df == di) "" else LogicaEventos.textoData(df)
                horaFim = if (e.diaInteiro) "" else LogicaEventos.textoHora(hf)
            }
        } catch (x: CancellationException) { throw x } catch (x: Exception) { erroCarga = mensagemDeEvento(x) }
        carregando = false
    }

    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        escopo.launch {
            val p = try { ProcessadorImagemAndroid(contexto.applicationContext, PerfilImagem.POST).preparar(uri.toString()) } catch (e: CancellationException) { throw e } catch (_: Exception) { null }
            if (p == null) aviso = "Não foi possível usar essa imagem. Escolha outra (JPEG, PNG ou WebP)."
            else { capaNova = p; removerCapa = false; aviso = null }
        }
    }

    val bitmapNova = remember(capaNova) { capaNova?.let { runCatching { BitmapFactory.decodeByteArray(it.bytes, 0, it.bytes.size)?.asImageBitmap() }.getOrNull() } }
    val caminhoAtual = original?.capa?.path
    val bitmapAtual by produceState<ImageBitmap?>(null, caminhoAtual, imagens) {
        value = if (caminhoAtual != null && imagens != null) imagens.carregar(listOf(caminhoAtual), larguraMaxPx = 1080).firstOrNull() else null
    }
    val temCapa = capaNova != null || (caminhoAtual != null && !removerCapa)

    fun salvar() {
        val t = TextosEvento(titulo, descricao, diaInteiro, dataInicio, horaInicio, dataFim, horaFim, local, link, endereco)
        when (val r = LogicaEventos.validarTextos(t, Instant.now())) {
            is ResultadoFormEvento.Invalido -> { erros = r.erros; aviso = "Confira os campos destacados." }
            is ResultadoFormEvento.Pronto -> {
                erros = ErrosEvento(); aviso = null; ocupado = true
                val alt = capaAlt.trim().takeIf { it.isNotEmpty() }
                if (alt != null && !Validacao.textoAlternativo(alt)) { erros = ErrosEvento(); aviso = "O texto da capa tem caracteres não permitidos."; ocupado = false; return }
                val capa = capaNova?.let { ImagemParaPublicar(it, alt) }
                escopo.launch {
                    try {
                        val id = if (idEditar == null) fonte.criarEvento(r.dados, capa)
                        else { fonte.editarEvento(idEditar, original?.postId, caminhoAtual, r.dados, capa, removerCapa); idEditar }
                        aoSalvo(id)
                    } catch (x: CancellationException) { throw x } catch (x: Exception) { aviso = mensagemDeEvento(x); ocupado = false }
                }
            }
        }
    }

    Column(Modifier.fillMaxSize().background(c.bgCanvas).imePadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text(if (idEditar == null) "Novo evento" else "Editar evento", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        when {
            carregando && erroCarga == null -> Column(Modifier.padding(EstagramSpacing.s4.dp)) { CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp) }
            erroCarga != null -> Text(erroCarga!!, color = c.statusError, modifier = Modifier.padding(EstagramSpacing.s4.dp))
            else -> Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s4.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
            ) {
                Campo("Título", titulo, { titulo = it.replace("\n", " ").take(160) }, erros.titulo, !ocupado, apoio = "${Validacao.pontos(titulo)}/${LogicaEventos.TITULO_MAX}")
                Campo("Descrição (opcional)", descricao, { descricao = it.take(2100) }, erros.descricao, !ocupado, linhas = 4, apoio = "${Validacao.pontos(descricao)}/${LogicaEventos.DESCRICAO_MAX}")

                Row(
                    Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                        .toggleable(value = diaInteiro, enabled = !ocupado, role = Role.Switch) { diaInteiro = it },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Dia inteiro", Modifier.weight(1f), color = c.textPrimary)
                    Switch(checked = diaInteiro, onCheckedChange = null, enabled = !ocupado)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Campo("Data de início", dataInicio, { dataInicio = LogicaEventos.mascaraData(it) }, null, !ocupado, Modifier.weight(1f), numerico = true, dica = "dd/mm/aaaa")
                    if (!diaInteiro) Campo("Hora", horaInicio, { horaInicio = LogicaEventos.mascaraHora(it) }, null, !ocupado, Modifier.weight(0.6f), numerico = true, dica = "hh:mm")
                }
                erros.inicio?.let { Erro(it) }
                Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Campo(if (diaInteiro) "Data final (opcional)" else "Data de término (opcional)", dataFim, { dataFim = LogicaEventos.mascaraData(it) }, null, !ocupado, Modifier.weight(1f), numerico = true, dica = "dd/mm/aaaa")
                    if (!diaInteiro) Campo("Hora", horaFim, { horaFim = LogicaEventos.mascaraHora(it) }, null, !ocupado, Modifier.weight(0.6f), numerico = true, dica = "hh:mm")
                }
                erros.fim?.let { Erro(it) }
                Text("Horário de Brasília. Sem data de término, vale o mesmo dia do início.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)

                Campo("Local", local, { local = it.replace("\n", " ").take(160) }, erros.local, !ocupado)
                Campo("Endereço (opcional)", endereco, { endereco = it.replace("\n", " ").take(220) }, erros.endereco, !ocupado)
                Text("Rua, número, bairro e cidade. Quem abrir o evento verá o botão \"Abrir no mapa\".", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Campo("Link (opcional, https://)", link, { link = it.replace(" ", "").take(320) }, erros.link, !ocupado, tecladoUrl = true)

                Text("Capa (opcional)", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                val previa: ImageBitmap? = if (capaNova != null) bitmapNova else if (!removerCapa) bitmapAtual else null
                previa?.let { Image(it, null, Modifier.fillMaxWidth().clip(RoundedCornerShape(EstagramRadius.md.dp)), contentScale = ContentScale.FillWidth) }
                Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    OutlinedButton(
                        onClick = { escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, enabled = !ocupado,
                        modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                    ) { Text(if (temCapa) "Trocar capa" else "Escolher capa") }
                    if (temCapa) TextButton(
                        onClick = { capaNova = null; removerCapa = caminhoAtual != null }, enabled = !ocupado,
                        modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                    ) { Text("Remover capa", color = c.statusError) }
                }
                if (temCapa) Campo("Descrição da imagem (acessibilidade, opcional)", capaAlt, { capaAlt = it.replace("\n", " ").take(200) }, null, !ocupado)

                aviso?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodyMedium) }
                Button(onClick = ::salvar, enabled = !ocupado, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) {
                    if (ocupado) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = c.actionOnPrimary)
                    else Text(if (idEditar == null) "Publicar evento" else "Salvar alterações")
                }
                Text(
                    if (idEditar == null) "O evento aparece no feed de todos os membros e sai de lá quando terminar." else "Quem ligou o lembrete recebe um aviso se a data ou o local mudarem.",
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
            }
        }
    }
}

@Composable
private fun Erro(texto: String) { Text(texto, color = LocalCores.current.statusError, style = MaterialTheme.typography.bodySmall) }

@Composable
private fun Campo(
    rotulo: String, valor: String, aoMudar: (String) -> Unit, erro: String?, habilitado: Boolean, modificador: Modifier = Modifier,
    linhas: Int = 1, apoio: String? = null, numerico: Boolean = false, dica: String? = null, tecladoUrl: Boolean = false,
) {
    OutlinedTextField(
        value = valor, onValueChange = aoMudar, label = { Text(rotulo) }, modifier = modificador.then(if (modificador == Modifier) Modifier.fillMaxWidth() else Modifier),
        enabled = habilitado, isError = erro != null, singleLine = linhas == 1, minLines = linhas, maxLines = if (linhas == 1) 1 else 8,
        placeholder = dica?.let { { Text(it) } },
        supportingText = (erro ?: apoio)?.let { { Text(it) } },
        keyboardOptions = KeyboardOptions(keyboardType = if (numerico) KeyboardType.Number else if (tecladoUrl) KeyboardType.Uri else KeyboardType.Text),
    )
}
