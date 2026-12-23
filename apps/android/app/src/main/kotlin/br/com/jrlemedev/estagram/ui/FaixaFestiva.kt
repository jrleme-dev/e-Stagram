package br.com.jrlemedev.estagram.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrlemedev.estagram.design.EstagramArtes
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.festivos.ControleFestivo

val LocalControleFestivo = compositionLocalOf<ControleFestivo?> { null }

// Faixa sempre escura nos dois modos (protótipo aprovado). São cores da ilustração, independentes do tema claro/escuro.
private val FaixaInicio = Color(0xFF141827)
private val FaixaTexto = Color.White
private val FaixaApoio = Color(0xFFF2F3FC)
private val FaixaBotao = Color(0x6610111A)

private fun parte(s: String) = Color(s.substring(1).toLong(16) or 0xFF000000)

/** Faixa de saudação no topo do feed; dispensável por conta, data e ano. Sem faixa (ou desligada), não ocupa espaço. */
@Composable
fun FaixaFestiva(modifier: Modifier = Modifier) {
    val controle = LocalControleFestivo.current ?: return
    val f = controle.festivo ?: return
    val c = LocalCores.current
    if (!f.banner || f.saudacao == null) return
    if (controle.dispensada(f)) {
        Box(
            modifier.heightIn(min = EstagramBrand.targetDp.dp).clickable(role = Role.Button) { controle.dispensar(f, false) }.padding(horizontal = EstagramSpacing.s3.dp),
            contentAlignment = Alignment.CenterStart,
        ) { Text("Mostrar saudação de ${f.nome}", color = c.actionLink, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium) }
        return
    }
    val arte = EstagramArtes.todas[f.paletaId]
    val noite = arte?.let { parte(it.noite) } ?: FaixaInicio
    val ouro = arte?.let { parte(it.ouro) } ?: FaixaTexto
    val contexto = LocalContext.current
    // "Remover animações" do sistema: mostra o quadro final, sem movimento.
    val movimento = remember {
        Settings.Global.getFloat(contexto.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    }
    val tempo = remember(f.chave) { Animatable(0f) }
    val entrada = remember(f.chave) { Animatable(if (movimento) 0f else 1f) }
    LaunchedEffect(f.chave, movimento) {
        if (movimento) {
            entrada.animateTo(1f, tween(380))
            tempo.animateTo(6000f, tween(6000, easing = LinearEasing))
        }
    }
    val cache = remember { CacheArte() }
    val descricao = "Saudação: ${f.nome}"
    BoxWithConstraints(
        modifier.fillMaxWidth().heightIn(min = 160.dp)
            .graphicsLayer { alpha = entrada.value; translationY = (1f - entrada.value) * 8.dp.toPx() }
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(FaixaInicio, noite)))
            .semantics { contentDescription = descricao },
    ) {
        if (arte?.faixa != null) {
            Canvas(Modifier.align(Alignment.CenterEnd).fillMaxHeight().size(maxWidth * 0.53f, maxHeight).clearAndSetSemantics { }) {
                // "meet" centralizado: a arte (360x200) cabe inteira na área da direita.
                val k = minOf(size.width / 360f, size.height / 200f)
                val dx = (size.width - 360f * k) / 2f
                val dy = (size.height - 200f * k) / 2f
                withTransform({ translate(dx, dy); scale(k, k, pivot = Offset.Zero) }) {
                    desenharArte(arte.faixa!!, cache, TempoArte(tempo.value, movimento))
                }
            }
        }
        Column(Modifier.padding(horizontal = 18.dp, vertical = 20.dp).fillMaxWidth(0.58f).align(Alignment.CenterStart)) {
            Text("GRUPO CRIAR", color = ouro, fontSize = 10.sp, letterSpacing = 1.6.sp, fontWeight = FontWeight.Bold)
            Text(
                f.saudacao, color = FaixaTexto, fontSize = 26.sp, lineHeight = 29.sp, letterSpacing = (-0.8).sp, fontWeight = FontWeight.Bold,
                maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(vertical = 8.dp).semantics { heading() },
            )
            f.apoio?.let { Text(it, color = FaixaApoio, fontSize = 12.sp, lineHeight = 17.sp) }
        }
        Box(
            Modifier.align(Alignment.TopEnd).padding(4.dp).size(48.dp).clip(RoundedCornerShape(12.dp)).background(FaixaBotao)
                .clickable(role = Role.Button, onClickLabel = "Dispensar saudação") { controle.dispensar(f, true) },
            contentAlignment = Alignment.Center,
        ) { Text("✕", color = FaixaTexto, fontSize = 16.sp) }
    }
}
