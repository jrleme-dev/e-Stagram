package br.com.jrlemedev.estagram.ui

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import java.io.File
import java.util.UUID
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.LogicaEnquete
import br.com.jrlemedev.estagram.publicar.ImagemEscolhida
import br.com.jrlemedev.estagram.publicar.PublicarViewModel
import br.com.jrlemedev.estagram.sessao.Validacao

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TelaPublicar(modelo: PublicarViewModel, aoPublicar: () -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(PublicarViewModel.MAX_IMAGENS)) { uris ->
        modelo.adicionar(uris.map { it.toString() })
    }
    val contexto = LocalContext.current
    var fotoPendente by rememberSaveable { mutableStateOf<String?>(null) }
    // A foto da câmera vai para um arquivo temporário do cache privado; é apagado assim que a imagem é preparada.
    val tirar = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val u = fotoPendente; fotoPendente = null
        if (u != null) {
            val apagar = { runCatching { contexto.contentResolver.delete(Uri.parse(u), null, null) }; Unit }
            if (ok) modelo.adicionar(listOf(u)) { apagar() } else apagar()
        }
    }
    val pontos = Validacao.pontos(s.texto)
    val ocupado = s.enviando || s.preparando > 0

    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Text("Nova publicação", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        OutlinedTextField(
            value = s.texto, onValueChange = modelo::mudarTexto, modifier = Modifier.fillMaxWidth(), minLines = 4, maxLines = 10,
            label = { Text("O que você quer compartilhar?") }, enabled = !s.enviando,
            isError = pontos > 280, supportingText = { Text("$pontos/280") }, colors = coresCampo(),
        )
        BotaoEmoji(aoEscolher = { modelo.mudarTexto(ListaEmoji.acrescentar(s.texto, it, 600)) }, enabled = !s.enviando)
        if (s.sugestoes.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                s.sugestoes.forEach { m ->
                    OutlinedButton(onClick = { modelo.escolherSugestao(m.usuario) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                        Text("@${m.usuario}")
                    }
                }
            }
        }
        s.enquete?.let { e ->
            CriarEnquete(
                e.opcoes, e.duracaoMin, !s.enviando, modelo::mudarOpcao, modelo::adicionarOpcao, modelo::removerOpcao, modelo::mudarDuracao,
            )
        }
        if (s.enquete == null) SeletorTemaPost(s.tema, !s.enviando, modelo::escolherTema)
        s.imagens.forEachIndexed { i, img -> ItemImagem(i + 1, img, !s.enviando, { modelo.remover(img.chave) }, { modelo.mudarAlt(img.chave, it) }) }
        if (s.preparando > 0) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                Text("Preparando imagem…", color = c.textSecondary)
            }
        }
        val podeAdicionar = !ocupado && s.imagens.size < PublicarViewModel.MAX_IMAGENS && s.enquete == null
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = {
                    val pasta = File(contexto.cacheDir, "publicar").apply { mkdirs() }
                    val uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.arquivos", File(pasta, "${UUID.randomUUID()}.jpg"))
                    fotoPendente = uri.toString()
                    tirar.launch(uri)
                },
                enabled = podeAdicionar, modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp),
            ) { Icon(Icones.Camera, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Câmera") }
            OutlinedButton(
                onClick = { escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                enabled = podeAdicionar, modifier = Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp),
            ) { Icon(Icones.Imagem, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Galeria") }
        }
        OutlinedButton(
            onClick = modelo::alternarEnquete, enabled = !ocupado && s.imagens.isEmpty(),
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) {
            Icon(Icones.Enquete, null, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp))
            Text(if (s.enquete != null) "Remover a enquete" else "Criar uma enquete")
        }
        Text("Imagens: ${s.imagens.size}/${PublicarViewModel.MAX_IMAGENS}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        s.erro?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodyMedium) }
        BotaoCarregando(
            "Publicar", "Publicando…", s.enviando, enabled = !ocupado && pontos <= 280,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { modelo.publicar(aoPublicar) }
    }
}

/** Campos da enquete: 2 a 4 opções e a duração. O texto do post, acima, é a pergunta. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CriarEnquete(
    opcoes: List<String>, duracaoMin: Int, habilitado: Boolean,
    aoMudar: (Int, String) -> Unit, aoAdicionar: () -> Unit, aoRemover: (Int) -> Unit, aoDuracao: (Int) -> Unit,
) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().background(c.bgRaised, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        Text("Enquete", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        Text("O texto acima é a pergunta. Ninguém vê quem votou em quê.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        opcoes.forEachIndexed { i, o ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = o, onValueChange = { aoMudar(i, it) }, modifier = Modifier.weight(1f), singleLine = true, enabled = habilitado,
                    label = { Text("Opção ${i + 1}") }, isError = Validacao.pontos(o) > LogicaEnquete.LIMITE_OPCAO,
                    supportingText = { Text("${Validacao.pontos(o)}/${LogicaEnquete.LIMITE_OPCAO}") },
                )
                if (opcoes.size > LogicaEnquete.OPCOES_MIN) {
                    IconButton(onClick = { aoRemover(i) }, enabled = habilitado, modifier = Modifier.size(EstagramBrand.targetDp.dp)) {
                        Icon(Icones.Fechar, contentDescription = "Remover opção ${i + 1}", tint = c.textSecondary)
                    }
                }
            }
        }
        if (opcoes.size < LogicaEnquete.OPCOES_MAX) {
            TextButton(onClick = aoAdicionar, enabled = habilitado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                Icon(Icones.Mais, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Adicionar opção")
            }
        }
        Text("Duração", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            LogicaEnquete.DURACOES.forEach { (min, rotulo) ->
                FilterChip(selected = duracaoMin == min, onClick = { aoDuracao(min) }, enabled = habilitado, label = { Text(rotulo) })
            }
        }
    }
}

@Composable
private fun ItemImagem(numero: Int, img: ImagemEscolhida, habilitado: Boolean, aoRemover: () -> Unit, aoMudarAlt: (String) -> Unit) {
    val c = LocalCores.current
    val bitmap = remember(img.chave) { BitmapFactory.decodeByteArray(img.imagem.bytes, 0, img.imagem.bytes.size)?.asImageBitmap() }
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        if (bitmap != null) {
            Image(
                bitmap, contentDescription = img.alt.ifBlank { "Prévia da imagem $numero" }, contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().heightIn(max = 220.dp).clip(RoundedCornerShape(EstagramRadius.md.dp)),
            )
        } else Box(Modifier.fillMaxWidth().size(120.dp).background(c.bgCanvas))
        OutlinedTextField(
            value = img.alt, onValueChange = aoMudarAlt, modifier = Modifier.fillMaxWidth(), enabled = habilitado, singleLine = true,
            label = { Text("Texto alternativo da imagem $numero (opcional)") },
            isError = !Validacao.textoAlternativo(img.alt.trim()), supportingText = { Text("${Validacao.pontos(img.alt)}/200") },
        )
        TextButton(onClick = aoRemover, enabled = habilitado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
            Text("Remover imagem $numero", color = c.statusError)
        }
    }
}
