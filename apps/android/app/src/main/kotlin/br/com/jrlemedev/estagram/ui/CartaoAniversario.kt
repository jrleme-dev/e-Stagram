package br.com.jrlemedev.estagram.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.aniversarios.FonteAniversarios
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.CartaoAniversarioNoFeed
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Fonte dos aniversários para as telas (cartão, campo de data, menu do mês); nula onde o recurso não está ligado (testes e prévias). */
val LocalAniversarios = staticCompositionLocalOf<FonteAniversarios?> { null }

/** Cartões cuja animação já tocou nesta sessão do app: rolar de volta até eles não repete o movimento. Limitado para não crescer. */
internal object AniversariosJaAnimados {
    private val vistos = object : LinkedHashMap<String, Unit>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Unit>?) = size > 100
    }
    @Synchronized fun jaFoi(chave: String): Boolean = vistos.containsKey(chave)
    @Synchronized fun marcar(chave: String) { vistos[chave] = Unit }
}

/** Duas passadas de 1,8 s quando o cartão aparece (mesmo tempo da web); depois a arte fica parada. */
private const val PASSADA_MS = 1800
private const val TOTAL_MS = PASSADA_MS * 2

/**
 * Corpo do cartão de aniversário do dia (ticket 69): avatar grande (ou até 6 no agrupado), texto fixo do sistema, convite para comentar e,
 * só para o aniversariante, "Ocultar meu cartão". A animação toca duas vezes na primeira vez que o cartão aparece para a pessoa
 * (o estado `visto` vive no banco e vale em web e Android) e então para; sem animações no sistema ou com "Remover animações" nasce parada.
 */
@Composable
fun CorpoCartaoAniversario(postId: String, cartao: CartaoAniversarioNoFeed, real: Boolean = true) {
    val c = LocalCores.current
    val fonte = LocalAniversarios.current
    val escopo = rememberCoroutineScope()
    val movimento = movimentoPermitido()
    val jaTocou = cartao.visto || AniversariosJaAnimados.jaFoi(postId)
    val progresso = remember(postId) { Animatable(if (movimento && !jaTocou) 0f else TOTAL_MS.toFloat()) }
    var oculto by remember(postId) { mutableStateOf(false) }
    var ocultando by remember(postId) { mutableStateOf(false) }

    // Entrar na composição (a lista só compõe o que está perto da tela) conta como "apareceu": toca e avisa o banco uma vez.
    LaunchedEffect(postId, movimento) {
        if (!cartao.visto && !AniversariosJaAnimados.jaFoi(postId)) {
            AniversariosJaAnimados.marcar(postId)
            if (real && fonte != null) {
                try { fonte.marcarCartaoVisto(postId) } catch (e: CancellationException) { throw e } catch (_: Exception) { }
            }
        }
        if (movimento && progresso.value < TOTAL_MS) {
            progresso.animateTo(TOTAL_MS.toFloat(), tween((TOTAL_MS - progresso.value).toInt(), easing = LinearEasing))
        }
    }
    if (oculto) return

    val pessoas = cartao.pessoas
    val unica = pessoas.singleOrNull()
    val minha = pessoas.firstOrNull { it.eu }
    val cores = listOf(c.marca.getOrElse(0) { c.actionLink }, c.accentDestaque, c.marca.getOrElse(1) { c.accentInfo }, c.statusSuccess)
    val confetes = listOf(c.statusWarning, c.marca.getOrElse(2) { c.accentInfo }, c.accentInfo, c.marca.getOrElse(0) { c.actionLink }, c.statusSuccess, c.accentDestaque, c.marca.getOrElse(1) { c.accentInfo }, c.statusWarning)

    Box(Modifier.fillMaxWidth().background(c.bgRaised, MaterialTheme.shapes.medium)) {
        // Decoração pura: balões e confete (fora da acessibilidade, sem tratar toque).
        Canvas(Modifier.matchParentSize().clearAndSetSemantics { }) { desenharArte(progresso.value, cores, confetes, c.borderControl, c.bgSurface) }
        Column(
            Modifier.fillMaxWidth().padding(start = EstagramSpacing.s4.dp, end = EstagramSpacing.s4.dp, top = EstagramSpacing.s5.dp, bottom = EstagramSpacing.s5.dp + 44.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            if (unica != null) AvatarIniciais(unica.nome, 96.dp, unica.id)
            else Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                pessoas.take(6).forEach { AvatarIniciais(it.nome, 56.dp, it.id) }
            }
            Text(
                LogicaAniversarios.tituloCartao(pessoas.map { it.nome }), style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
                textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
            )
            if (unica == null) Text(pessoas.joinToString(", ") { it.nome }, style = MaterialTheme.typography.bodyMedium, color = c.actionLink, textAlign = TextAlign.Center)
            Text(LogicaAniversarios.INVITE, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
            if (minha != null && real && fonte != null) {
                TextButton(
                    onClick = {
                        ocultando = true
                        escopo.launch {
                            try { fonte.ocultarCartao(postId); oculto = true } catch (e: CancellationException) { throw e } catch (_: Exception) { ocultando = false }
                        }
                    },
                    enabled = !ocultando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text(if (ocultando) "Ocultando…" else "Ocultar meu cartão") }
            }
        }
    }
}

private val BALOES_X = floatArrayOf(0.08f, 0.24f, 0.78f, 0.92f)
private val BALOES_ATRASO = floatArrayOf(0f, 0.09f, 0.04f, 0.13f)
private val CONFETES_XY = arrayOf(
    floatArrayOf(0.14f, 0.12f, 20f), floatArrayOf(0.33f, 0.06f, -30f), floatArrayOf(0.46f, 0.18f, 45f), floatArrayOf(0.60f, 0.08f, 10f),
    floatArrayOf(0.71f, 0.20f, -15f), floatArrayOf(0.86f, 0.10f, 35f), floatArrayOf(0.05f, 0.30f, 60f), floatArrayOf(0.95f, 0.32f, -50f),
)

private fun easeOut(t: Float): Float { val k = 1f - t.coerceIn(0f, 1f); return 1f - k * k * k }

/**
 * Balões sobem de baixo e o confete cai de cima a cada passada; ao final de [TOTAL_MS] tudo fica na posição de repouso
 * (balões na faixa de baixo, confete espalhado em cima, como o cartão parado da web).
 */
private fun DrawScope.desenharArte(ms: Float, baloes: List<Color>, confetes: List<Color>, fio: Color, brilho: Color) {
    val w = size.width
    val h = size.height
    val parado = ms >= TOTAL_MS
    val fase = if (parado) 1f else (ms % PASSADA_MS) / PASSADA_MS
    val bw = 34.dp.toPx()
    val bh = 56.dp.toPx()
    BALOES_X.forEachIndexed { i, fx ->
        val local = if (parado) 1f else easeOut((fase - BALOES_ATRASO[i]) / 0.55f)
        val alfa = if (parado) 1f else (local * 3f).coerceIn(0f, 1f)
        val repousoY = h - bh + 6.dp.toPx()
        val y = repousoY + (1f - local) * (h * 0.9f)
        val x = w * fx
        val cor = baloes[i % baloes.size].copy(alpha = alfa)
        drawOval(cor, Offset(x - bw / 2f * 0.85f, y), Size(bw * 0.85f, bh * 0.6f))
        drawCircle(cor, 3.dp.toPx(), Offset(x, y + bh * 0.6f + 1.dp.toPx()))
        drawLine(fio.copy(alpha = alfa), Offset(x, y + bh * 0.6f + 3.dp.toPx()), Offset(x, y + bh), 1.dp.toPx())
        drawOval(brilho.copy(alpha = 0.35f * alfa), Offset(x - bw * 0.3f, y + bh * 0.1f), Size(bw * 0.14f, bh * 0.2f))
    }
    CONFETES_XY.forEachIndexed { i, (fx, fy, giro) ->
        val local = if (parado) 1f else easeOut((fase - i * 0.05f) / 0.6f)
        val alfa = if (parado) 0.85f else (local * 2f).coerceIn(0f, 1f) * 0.85f
        val x = w * fx
        val y = h * 0.55f * fy * 2f * local + (1f - local) * -h * 0.25f
        rotate(giro + (if (parado) 0f else (1f - local) * 120f), Offset(x, y)) {
            drawRoundRect(confetes[i % confetes.size].copy(alpha = alfa), Offset(x, y), Size(8.dp.toPx(), 4.dp.toPx()), CornerRadius(1.dp.toPx()))
        }
    }
}
