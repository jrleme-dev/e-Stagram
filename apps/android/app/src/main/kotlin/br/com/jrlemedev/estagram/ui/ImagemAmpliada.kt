package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.ImagemFeed

/**
 * Visualizador em tela cheia das imagens de um post: deslizar para as outras, pinça ou toque duplo para ampliar.
 * Só mostra imagens já carregadas (nada novo é baixado aqui) e usa só tokens de cor do tema.
 */
@Composable
fun ImagemAmpliada(imagens: List<ImagemFeed>, bitmaps: List<ImageBitmap?>, inicial: Int, aoFechar: () -> Unit) {
    val c = LocalCores.current
    val total = imagens.size.coerceAtMost(4)
    val pager = rememberPagerState(initialPage = inicial.coerceIn(0, (total - 1).coerceAtLeast(0)), pageCount = { total })
    var ampliada by remember { mutableStateOf(false) }
    Dialog(onDismissRequest = aoFechar, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        BackHandler(onBack = aoFechar)
        Box(Modifier.fillMaxSize().background(c.bgCanvas)) {
            HorizontalPager(pager, Modifier.fillMaxSize(), userScrollEnabled = !ampliada) { i ->
                val rotulo = imagens[i].alt ?: "Imagem ${i + 1} de $total da publicação"
                val bmp = bitmaps.getOrNull(i)
                if (bmp != null) {
                    ImagemComZoom(bmp, rotulo, ativa = pager.currentPage == i) { ampliada = it }
                } else {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Imagem indisponível", color = c.textSecondary) }
                }
            }
            Box(
                Modifier.align(Alignment.TopEnd).padding(EstagramSpacing.s2.dp).size(EstagramBrand.targetDp.dp)
                    .background(c.bgSurface, androidx.compose.foundation.shape.CircleShape)
                    .clickable(role = Role.Button, onClickLabel = "Fechar a imagem", onClick = aoFechar),
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Fechar, null, tint = c.textPrimary, modifier = Modifier.size(22.dp)) }
            if (total > 1) {
                Text(
                    "${pager.currentPage + 1} de $total", color = c.textPrimary,
                    modifier = Modifier.align(Alignment.BottomCenter).padding(EstagramSpacing.s4.dp)
                        .background(c.bgSurface, androidx.compose.foundation.shape.RoundedCornerShape(50)).padding(horizontal = 12.dp, vertical = 4.dp),
                )
            }
        }
    }
}

private const val ESCALA_MAXIMA = 5f

@Composable
private fun ImagemComZoom(bmp: ImageBitmap, rotulo: String, ativa: Boolean, aoMudarZoom: (Boolean) -> Unit) {
    var escala by remember { mutableFloatStateOf(1f) }
    var deslocamento by remember { mutableStateOf(Offset.Zero) }
    var tamanho by remember { mutableStateOf(IntSize.Zero) }
    // Ao sair desta página, volta ao tamanho normal (e libera o deslizar do pager).
    LaunchedEffect(ativa) { if (!ativa) { escala = 1f; deslocamento = Offset.Zero } }
    LaunchedEffect(escala, ativa) { if (ativa) aoMudarZoom(escala > 1.01f) }

    fun limitar(o: Offset, e: Float): Offset {
        val mx = tamanho.width * (e - 1f) / 2f
        val my = tamanho.height * (e - 1f) / 2f
        return Offset(o.x.coerceIn(-mx, mx), o.y.coerceIn(-my, my))
    }

    Box(
        Modifier.fillMaxSize().onSizeChanged { tamanho = it }
            .pointerInput(Unit) {
                detectTapGestures(onDoubleTap = {
                    if (escala > 1.01f) { escala = 1f; deslocamento = Offset.Zero } else escala = 2.5f
                })
            }
            .pointerInput(Unit) {
                // Com 1 dedo e sem zoom o gesto passa para o pager (trocar de imagem); com 2 dedos ou já ampliada, a imagem consome.
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val ev = awaitPointerEvent(PointerEventPass.Main)
                        if (ev.changes.size > 1 || escala > 1.01f) {
                            val nova = (escala * ev.calculateZoom()).coerceIn(1f, ESCALA_MAXIMA)
                            val pan = ev.calculatePan()
                            escala = nova
                            deslocamento = if (nova <= 1.01f) Offset.Zero else limitar(deslocamento + pan, nova)
                            ev.changes.forEach { if (it.positionChanged()) it.consume() }
                        }
                    } while (ev.changes.any { it.pressed && !it.changedToUp() })
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Image(
            bmp, rotulo, Modifier.fillMaxSize().semantics { contentDescription = rotulo }.graphicsLayer {
                scaleX = escala; scaleY = escala; translationX = deslocamento.x; translationY = deslocamento.y
            },
            contentScale = ContentScale.Fit,
        )
    }
}
