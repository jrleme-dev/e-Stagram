package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private fun caminho(d: String): Path = PathParser().parsePathString(d).toPath()

/**
 * Logotipo (mesmo desenho de apps/web/src/components/ui/Logo.tsx, viewBox 64): balão com moldura em degradê,
 * grupo de pessoas e ponto de notificação. Cores só dos tokens.
 */
@Composable
fun LogoMarca(tamanho: Dp = 32.dp) {
    val c = LocalCores.current
    val balao = remember { caminho("M22 6h20a16 16 0 0 1 16 16v14a16 16 0 0 1-16 16H34l-6 7-4-7h-2A16 16 0 0 1 6 36V22A16 16 0 0 1 22 6Z") }
    val ladoEsq = remember { caminho("M14 38a7 7 0 0 1 7-7 7 7 0 0 1 3 .7v6.3h-10Z") }
    val ladoDir = remember { caminho("M50 38a7 7 0 0 0-7-7 7 7 0 0 0-3 .7v6.3h10Z") }
    val centro = remember { caminho("M23 39a9 9 0 0 1 18 0v1H23v-1Z") }
    // Imagem decorativa: o nome "e-Stagram" já vem em texto ao lado.
    Canvas(Modifier.size(tamanho).clearAndSetSemantics { }) {
        scale(size.width / 64f, size.width / 64f, pivot = Offset.Zero) {
            drawPath(
                balao,
                Brush.linearGradient(c.marca, start = Offset(0f, 0f), end = Offset(64f, 64f)),
                style = Stroke(width = 6f, join = StrokeJoin.Round, cap = StrokeCap.Round),
            )
            drawCircle(c.actionLink, 4f, Offset(21f, 24f)); drawCircle(c.actionLink, 4f, Offset(43f, 24f))
            drawPath(ladoEsq, c.actionLink); drawPath(ladoDir, c.actionLink)
            drawCircle(c.textPrimary, 5f, Offset(32f, 21f)); drawPath(centro, c.textPrimary)
            drawCircle(c.bgCanvas, 8f, Offset(50f, 12f))
            drawCircle(c.marca.last(), 5.5f, Offset(50f, 12f))
        }
    }
}

/** Logotipo + nome ("e" em destaque, como na web). */
@Composable
fun LogoCompleto(tamanho: Dp = 32.dp) {
    val c = LocalCores.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        LogoMarca(tamanho)
        Spacer(Modifier.width(10.dp))
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(color = c.actionLink)) { append("e") }
                append("-Stagram")
            },
            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.2).sp),
            color = c.textPrimary,
        )
        OrnamentoFestivo()
    }
}

/** Ornamento da data festiva ao lado do nome (28 dp; decorativo, fora da árvore de acessibilidade). Nada no tema padrão. */
@Composable
fun OrnamentoFestivo(tamanho: Dp = 28.dp) {
    val festivo = LocalFestivo.current ?: return
    val nos = remember(festivo.paletaId) { br.com.jrlemedev.estagram.design.EstagramArtes.todas[festivo.paletaId]?.ornamento } ?: return
    val cache = remember { CacheArte() }
    val brilho = intensidadeDoBrilho()
    val destaque = LocalCores.current.accentDestaque
    Spacer(Modifier.width(8.dp))
    Canvas(Modifier.size(tamanho).clearAndSetSemantics { }) {
        desenharHalo(destaque, brilho)
        scale(size.width / 100f, size.width / 100f, pivot = Offset.Zero) { desenharArte(nos, cache, null) }
    }
}
