package br.com.jrlemedev.estagram.ui

import android.graphics.BitmapFactory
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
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
            isError = pontos > 280, supportingText = { Text("$pontos/280") },
        )
        if (s.sugestoes.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                s.sugestoes.forEach { m ->
                    OutlinedButton(onClick = { modelo.escolherSugestao(m.usuario) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                        Text("@${m.usuario}")
                    }
                }
            }
        }
        s.imagens.forEachIndexed { i, img -> ItemImagem(i + 1, img, !s.enviando, { modelo.remover(img.chave) }, { modelo.mudarAlt(img.chave, it) }) }
        if (s.preparando > 0) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                Text("Preparando imagem…", color = c.textSecondary)
            }
        }
        OutlinedButton(
            onClick = { escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            enabled = !ocupado && s.imagens.size < PublicarViewModel.MAX_IMAGENS,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text("Adicionar imagens (${s.imagens.size}/${PublicarViewModel.MAX_IMAGENS})") }
        s.erro?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodyMedium) }
        Button(
            onClick = { modelo.publicar(aoPublicar) }, enabled = !ocupado && pontos <= 280,
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text(if (s.enviando) "Publicando…" else "Publicar") }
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
