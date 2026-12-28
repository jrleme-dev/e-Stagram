package br.com.jrlemedev.estagram.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.drawscope.Stroke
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

/** Cores da arte "Festa" (só tokens): violeta, rosa, ouro decorativo e ciano. */
internal class PaletaFesta(val a: Color, val b: Color, val ouro: Color, val d: Color) {
    val aneis get() = listOf(a, b, d)
    val baloes get() = listOf(a, b, ouro, d)
    val confetes get() = listOf(a, b, ouro, d, a, ouro, b, d)
}

@Composable
internal fun paletaFesta(): PaletaFesta {
    val c = LocalCores.current
    return PaletaFesta(c.marca.getOrElse(1) { c.actionLink }, c.marca.getOrElse(2) { c.accentInfo }, EstagramBrand.festaOuro, c.marca.getOrElse(0) { c.actionLink })
}

/** Rosto com anel de 3 dp na cor da vez e uma folga entre a foto e o anel (como o cartão da web). */
@Composable
internal fun RostoComAnel(nome: String, perfilId: String, tamanho: androidx.compose.ui.unit.Dp, anel: Color) {
    Box(Modifier.border(3.dp, anel, CircleShape).padding(3.dp)) { AvatarIniciais(nome, tamanho, perfilId) }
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
    val paleta = paletaFesta()
    var confirmaOcultar by remember(postId) { mutableStateOf(false) }

    Box(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(c.bgRaised).border(1.dp, paleta.a.copy(alpha = 0.3f), MaterialTheme.shapes.medium)) {
        // Decoração pura: fundo, anéis de parede, balões e confete (fora da acessibilidade, sem tratar toque).
        Canvas(Modifier.matchParentSize().clearAndSetSemantics { }) { desenharArte(progresso.value, paleta, c.borderControl, c.bgSurface, comBaloes = true) }
        Column(
            Modifier.fillMaxWidth().padding(start = EstagramSpacing.s4.dp, end = EstagramSpacing.s4.dp, top = 72.dp, bottom = EstagramSpacing.s4.dp + 44.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            if (unica != null) RostoComAnel(unica.nome, unica.id, 96.dp, paleta.a)
            else Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                pessoas.take(6).forEachIndexed { i, p -> RostoComAnel(p.nome, p.id, 56.dp, paleta.aneis[i % 3]) }
            }
            Text(
                LogicaAniversarios.tituloCartao(pessoas.map { it.nome }), style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
                textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
            )
            if (unica == null) Text(pessoas.joinToString(" · ") { it.nome }, style = MaterialTheme.typography.bodyMedium, color = c.actionLink, textAlign = TextAlign.Center)
            Text(LogicaAniversarios.INVITE, style = MaterialTheme.typography.bodyMedium, color = c.textSecondary, textAlign = TextAlign.Center)
            if (minha != null && real && fonte != null) {
                OutlinedButton(
                    onClick = { confirmaOcultar = true }, enabled = !ocultando, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text(if (ocultando) "Ocultando…" else "Ocultar meu cartão") }
            }
        }
    }
    if (confirmaOcultar && fonte != null) {
        AlertDialog(
            onDismissRequest = { confirmaOcultar = false },
            title = { Text("Ocultar meu cartão?") },
            text = { Text("O cartão deste ano ficará oculto e não voltará se você cadastrar a data novamente.") },
            dismissButton = { TextButton(onClick = { confirmaOcultar = false }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
            confirmButton = {
                Button(
                    onClick = {
                        confirmaOcultar = false; ocultando = true
                        escopo.launch {
                            try { fonte.ocultarCartao(postId); oculto = true } catch (e: CancellationException) { throw e } catch (_: Exception) { ocultando = false }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.statusError, contentColor = c.actionOnPrimary), modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text("Ocultar cartão") }
            },
        )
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
 * Arte "Festa" (ticket 69d): brilho violeta no topo, anéis de parede, confete na faixa de 72 dp de cima e balões na faixa de 44 dp de baixo.
 * Em [ms] < [TOTAL_MS] os balões sobem e o confete cai a cada passada; a partir de [TOTAL_MS] tudo fica em repouso (cartão parado).
 */
internal fun DrawScope.desenharArte(ms: Float, paleta: PaletaFesta, fio: Color, brilho: Color, comBaloes: Boolean) {
    val w = size.width
    val h = size.height
    drawRect(Brush.radialGradient(listOf(paleta.a.copy(alpha = 0.16f), Color.Transparent), center = Offset(w / 2f, 0f), radius = w * 0.85f))
    val traco = Stroke(1.5.dp.toPx())
    val anel = paleta.a.copy(alpha = 0.2f)
    drawCircle(anel, 90.dp.toPx(), Offset(w + 10.dp.toPx(), -10.dp.toPx()), style = traco)
    drawCircle(anel, 62.dp.toPx(), Offset(w + 10.dp.toPx(), -10.dp.toPx()), style = traco)
    drawCircle(anel, 70.dp.toPx(), Offset(-10.dp.toPx(), h + 10.dp.toPx()), style = traco)
    val parado = ms >= TOTAL_MS
    val fase = if (parado) 1f else (ms % PASSADA_MS) / PASSADA_MS
    val zona = 72.dp.toPx()
    CONFETES_XY.forEachIndexed { i, (fx, fy, giro) ->
        val local = if (parado) 1f else easeOut((fase - i * 0.05f) / 0.6f)
        val alfa = (if (parado) 1f else (local * 2f).coerceIn(0f, 1f)) * 0.85f
        val x = w * fx
        val y = zona * (fy * 2.6f).coerceAtMost(0.9f) * local - (1f - local) * zona
        rotate(giro + (if (parado) 0f else (1f - local) * 120f), Offset(x, y)) {
            drawRoundRect(paleta.confetes[i % paleta.confetes.size].copy(alpha = alfa), Offset(x, y), Size(7.dp.toPx(), 15.dp.toPx()), CornerRadius(2.dp.toPx()))
        }
    }
    if (!comBaloes) return
    val bw = 34.dp.toPx()
    val bh = 56.dp.toPx()
    BALOES_X.forEachIndexed { i, fx ->
        val local = if (parado) 1f else easeOut((fase - BALOES_ATRASO[i]) / 0.55f)
        val alfa = if (parado) 1f else (local * 3f).coerceIn(0f, 1f)
        val repousoY = h - bh + 6.dp.toPx()
        val y = repousoY + (1f - local) * (h * 0.9f)
        val x = w * fx
        val cor = paleta.baloes[i % paleta.baloes.size].copy(alpha = alfa)
        val corpo = bh * 0.78f
        drawOval(cor, Offset(x - bw / 2f, y), Size(bw, corpo))
        drawOval(brilho.copy(alpha = 0.35f * alfa), Offset(x - bw * 0.3f, y + corpo * 0.14f), Size(bw * 0.18f, corpo * 0.26f))
        drawCircle(cor, 3.dp.toPx(), Offset(x, y + corpo + 1.dp.toPx()))
        drawLine(fio.copy(alpha = alfa), Offset(x, y + corpo + 3.dp.toPx()), Offset(x, y + bh), 1.dp.toPx())
    }
}
