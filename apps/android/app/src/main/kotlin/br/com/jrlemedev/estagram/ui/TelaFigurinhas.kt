package br.com.jrlemedev.estagram.ui

import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.drawable.AnimatedImageDrawable
import android.os.Build
import android.provider.Settings
import android.widget.ImageView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import br.com.jrlemedev.estagram.audio.SomFigurinha
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.FigurinhaApp
import java.nio.ByteBuffer

/**
 * Figurinha na tela. WebP animado anima a partir do Android 9 (API 28) e só se o sistema não tiver as animações
 * desligadas; no resto aparece o primeiro quadro. Falha de download ou arquivo removido: bloco neutro.
 */
@Composable
fun ImagemFigurinha(caminho: String, animada: Boolean, imagens: CarregadorImagens, lado: Dp, modifier: Modifier = Modifier, somPath: String? = null) {
    val c = LocalCores.current
    val contexto = LocalContext.current
    val bytes by produceState<ByteArray?>(null, caminho) { value = imagens.figurinha(caminho) }
    val b = bytes
    val animar = animada && Build.VERSION.SDK_INT >= 28 &&
        Settings.Global.getFloat(contexto.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    val escopo = androidx.compose.runtime.rememberCoroutineScope()
    // Com som, tocar na figurinha toca o som (nunca toca sozinho).
    val aoTocar = if (somPath != null) Modifier.clickable(onClickLabel = "Tocar o som da figurinha") {
        escopo.launch { imagens.figurinha(somPath)?.let { SomFigurinha.tocar(it) } }
    } else Modifier
    Box(modifier.size(lado).then(aoTocar).semantics { contentDescription = if (somPath != null) "Figurinha com som" else "Figurinha" }, contentAlignment = Alignment.Center) {
        if (b == null) {
            Box(Modifier.size(lado).background(c.bgRaised, RoundedCornerShape(EstagramRadius.sm.dp)))
        } else if (animar) {
            AndroidView(
                factory = { ctx -> ImageView(ctx).apply { scaleType = ImageView.ScaleType.FIT_CENTER } },
                update = { v ->
                    val d = runCatching { ImageDecoder.decodeDrawable(ImageDecoder.createSource(ByteBuffer.wrap(b))) }.getOrNull()
                    v.setImageDrawable(d)
                    (d as? AnimatedImageDrawable)?.apply { repeatCount = AnimatedImageDrawable.REPEAT_INFINITE; start() }
                },
                modifier = Modifier.size(lado),
            )
        } else {
            val bmp = remember(b) { BitmapFactory.decodeByteArray(b, 0, b.size)?.asImageBitmap() }
            if (bmp != null) Image(bmp, null, Modifier.size(lado), contentScale = ContentScale.Fit)
        }
        if (somPath != null) Text("🔊", modifier = Modifier.align(Alignment.BottomEnd), style = MaterialTheme.typography.bodyMedium)
    }
}

/** Biblioteca comum de figurinhas num painel inferior: Todas / Minhas, rolagem com "ver mais" e criar a partir de uma imagem. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SeletorFigurinhas(modelo: PostViewModel, imagens: CarregadorImagens, aoEscolher: (FigurinhaApp) -> Unit, aoFechar: () -> Unit) {
    val c = LocalCores.current
    val estado by modelo.figurinhas.collectAsState()
    LaunchedEffect(Unit) { modelo.abrirFigurinhas() }
    val contexto = LocalContext.current
    val escopo = androidx.compose.runtime.rememberCoroutineScope()
    var pendente by remember { mutableStateOf<String?>(null) }
    var som by remember { mutableStateOf<ByteArray?>(null) }
    var gravando by remember { mutableStateOf(false) }
    var avisoSom by remember { mutableStateOf<String?>(null) }
    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        uri?.let { pendente = it.toString(); som = null; avisoSom = null }
    }
    fun gravar() {
        gravando = true; avisoSom = null
        escopo.launch {
            val bytes = SomFigurinha.gravar(contexto)
            gravando = false
            if (bytes != null) som = bytes else avisoSom = "Não foi possível gravar o som."
        }
    }
    val pedirMicrofone = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) gravar() else avisoSom = "Sem permissão do microfone. Libere nas configurações do aparelho para gravar o som."
    }
    ModalBottomSheet(onDismissRequest = aoFechar, containerColor = c.bgSurface) {
        Column(Modifier.padding(horizontal = EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Text("Figurinhas", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
            Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                FilterChip(selected = !estado.minhas, onClick = { if (estado.minhas) modelo.trocarAbaFigurinhas(false) }, label = { Text("Todas") })
                FilterChip(selected = estado.minhas, onClick = { if (!estado.minhas) modelo.trocarAbaFigurinhas(true) }, label = { Text("Minhas") })
                OutlinedButton(
                    onClick = { escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    enabled = !estado.criando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text(if (estado.criando) "Criando…" else "Criar figurinha") }
            }
            pendente?.let {
                Column(Modifier.fillMaxWidth().background(c.bgRaised, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Text("Nova figurinha com a imagem escolhida", color = c.textPrimary)
                    Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedButton(
                            onClick = {
                                if (androidx.core.content.ContextCompat.checkSelfPermission(contexto, android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) gravar()
                                else pedirMicrofone.launch(android.Manifest.permission.RECORD_AUDIO)
                            },
                            enabled = !gravando && !estado.criando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                        ) { Text(if (gravando) "Gravando (3 s)…" else if (som != null) "Regravar som" else "Gravar som (até 3 s)") }
                        som?.let { b ->
                            TextButton(onClick = { SomFigurinha.tocar(b) }, enabled = !estado.criando) { Text("Ouvir") }
                            TextButton(onClick = { som = null }, enabled = !estado.criando) { Text("Remover som") }
                        }
                    }
                    avisoSom?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall) }
                    Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                        androidx.compose.material3.Button(
                            onClick = { modelo.criarFigurinha(it, som) { f -> pendente = null; som = null; aoEscolher(f) } },
                            enabled = !gravando && !estado.criando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                        ) { Text(if (estado.criando) "Criando…" else "Criar e usar") }
                        TextButton(onClick = { pendente = null; som = null }, enabled = !estado.criando) { Text("Cancelar") }
                    }
                }
            }
            estado.erro?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall) }
            if (estado.itens.isEmpty() && !estado.carregando && estado.erro == null) {
                Text("Nenhuma figurinha aqui. Crie a primeira a partir de uma imagem sua.", color = c.textSecondary)
            }
            LazyVerticalGrid(
                columns = GridCells.Adaptive(88.dp), modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp),
                horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
            ) {
                items(estado.itens, key = { it.id }) { f ->
                    Box(
                        Modifier.aspectRatio(1f).clip(RoundedCornerShape(EstagramRadius.sm.dp)).background(c.bgRaised)
                            .clickable(onClickLabel = "Usar figurinha") { aoEscolher(f) },
                        contentAlignment = Alignment.Center,
                    ) { ImagemFigurinha(f.path, f.animada, imagens, 80.dp); if (f.somPath != null) Text("🔊", modifier = Modifier.align(Alignment.BottomEnd).padding(2.dp), style = MaterialTheme.typography.bodySmall) }
                }
            }
            if (estado.proximo != null) TextButton(onClick = modelo::maisFigurinhas, enabled = !estado.carregando) { Text(if (estado.carregando) "Carregando…" else "Ver mais") }
            Box(Modifier.size(EstagramSpacing.s3.dp))
        }
    }
}
