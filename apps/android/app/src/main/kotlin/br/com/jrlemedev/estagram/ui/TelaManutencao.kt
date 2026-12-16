package br.com.jrlemedev.estagram.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect

/** Tela animada de manutenção: duas engrenagens girando e três pontos pulsando. Sem ação possível; volta sozinha. */
@Composable
fun TelaManutencao() {
    val c = LocalCores.current
    val t = rememberInfiniteTransition(label = "manutencao")
    val giro by t.animateFloat(0f, 360f, infiniteRepeatable(tween(6000, easing = LinearEasing), RepeatMode.Restart), label = "giro")
    val pulso by t.animateFloat(0f, 1f, infiniteRepeatable(tween(1200, easing = LinearEasing), RepeatMode.Restart), label = "pulso")
    Column(
        Modifier.fillMaxSize().padding(24.dp).semantics { contentDescription = "Estamos atualizando o e-Stagram. Voltamos em breve." },
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val cor = c.actionPrimary
        Canvas(Modifier.size(120.dp, 100.dp)) {
            engrenagem(cor, Offset(36.dp.toPx(), 36.dp.toPx()), 31.dp.toPx(), 10.dp.toPx(), giro)
            engrenagem(cor, Offset(85.dp.toPx(), 69.dp.toPx()), 19.dp.toPx(), 8.dp.toPx(), -giro * 1.5f)
        }
        Text("Estamos atualizando o e-Stagram", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, textAlign = TextAlign.Center)
        Text("Voltamos em breve. Você não precisa fazer nada: o app volta sozinho.", color = c.textSecondary, textAlign = TextAlign.Center)
        Canvas(Modifier.size(60.dp, 12.dp)) {
            for (i in 0..2) {
                val fase = ((pulso - i * 0.17f) % 1f + 1f) % 1f
                val brilho = if (fase < 0.5f) 0.25f + 1.5f * fase else 1f - 1.5f * (fase - 0.5f)
                drawCircle(cor.copy(alpha = brilho.coerceIn(0.25f, 1f)), 5.dp.toPx(), Offset(6.dp.toPx() + i * 24.dp.toPx(), 6.dp.toPx()))
            }
        }
    }
}

private fun DrawScope.engrenagem(cor: Color, centro: Offset, raio: Float, espessura: Float, graus: Float) {
    rotate(graus, centro) {
        drawCircle(
            cor, raio, centro,
            style = Stroke(espessura, pathEffect = PathEffect.dashPathEffect(floatArrayOf(espessura * 1.2f, espessura * 0.9f))),
        )
    }
}
