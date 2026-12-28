package br.com.jrlemedev.estagram.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import br.com.jrlemedev.estagram.design.NoTema
import br.com.jrlemedev.estagram.design.TemaPostArte

/**
 * Arte dos temas de post (ticket 68d). O catálogo e os nós vêm de `EstagramTemasPost` (gerado em packages/design-tokens, o
 * mesmo da web). Aqui só se desenha: motivo animado (2 ciclos quando o cartão aparece, depois para) e grafismo de fundo.
 */

/** Cor do tema (versão clara ou escura) como [Color]. */
fun TemaPostArte.cor(escuro: Boolean): Color = corDeHex(if (escuro) corEscuro else corClaro) ?: Color.Unspecified

internal fun corDeHex(s: String?): Color? {
    if (s == null || s.length != 7 || !s.startsWith("#")) return null
    val v = s.substring(1).toLongOrNull(16) ?: return null
    return Color(v or 0xFF000000)
}

/** Cache dos caminhos interpretados e das caixas de cada grupo (o pivô das animações é o centro da caixa do grupo, como no SVG). */
class CacheTema {
    val caminhos = HashMap<String, Path>()
    val caixas = java.util.IdentityHashMap<NoTema.Grupo, Rect>()
}

/** Quadro de uma animação: deslocamento (unidades do desenho), giro (graus), escala e opacidade. */
internal data class Quadro(val dx: Float = 0f, val dy: Float = 0f, val giro: Float = 0f, val escala: Float = 1f, val alfa: Float = 1f)

/** Duração de um ciclo em ms e quantidade de ciclos; igual ao `temas-post.css`. */
internal object TemposTema {
    const val CICLOS = 2
    /** Tempo total para dar o movimento por terminado (maior atraso 1 s + 2 ciclos de 2,15 s). */
    const val TOTAL_MS = 5400f
    fun ciclo(anim: String?, doGrupoMusica: Boolean): Float = when {
        doGrupoMusica -> 1200f
        anim == "quicar" -> 1000f
        anim == "cruzar" -> 2150f
        else -> 1800f
    }
}

/** Suaviza como `ease-in-out` (aproximação por smoothstep). */
private fun suave(x: Float): Float { val k = x.coerceIn(0f, 1f); return k * k * (3f - 2f * k) }
private fun mistura(a: Float, b: Float, k: Float) = a + (b - a) * k

/** Vai e volta: 0 → 1 no meio do ciclo → 0, com suavização em cada metade (keyframe a 50%). */
private fun pico(p: Float): Float = if (p < 0.5f) suave(p / 0.5f) else suave((1f - p) / 0.5f)

/**
 * Quadro da animação [anim] no instante [ms] (já descontado o atraso do grupo). Fora dos ciclos, ou sem movimento, é o quadro parado.
 * [pulso] é a animação do tema Música (todos os grupos).
 */
internal fun quadroDaAnimacao(anim: String?, ms: Float, cicloMs: Float, pulso: Boolean): Quadro {
    if (ms < 0f || ms >= TemposTema.CICLOS * cicloMs) return Quadro()
    val p = (ms % cicloMs) / cicloMs
    if (pulso) {
        // tp-pulso: 35% cresce 9% e sobe 6; 65% encolhe 3%.
        return when {
            p < 0.35f -> { val k = suave(p / 0.35f); Quadro(dy = -6f * k, escala = mistura(1f, 1.09f, k)) }
            p < 0.65f -> { val k = suave((p - 0.35f) / 0.30f); Quadro(dy = mistura(-6f, 0f, k), escala = mistura(1.09f, 0.97f, k)) }
            else -> { val k = suave((p - 0.65f) / 0.35f); Quadro(escala = mistura(0.97f, 1f, k)) }
        }
    }
    return when (anim) {
        "erguer" -> pico(p).let { Quadro(dy = -10f * it, giro = -7f * it) }
        "ondular" -> pico(p).let { Quadro(dx = 7f * it, dy = -3f * it) }
        "quicar" -> pico(p).let { Quadro(dy = -16f * it, giro = 35f * it) }
        "cruzar" -> pico(p).let { Quadro(dx = 10f * it, dy = -8f * it, giro = -6f * it) }
        "subir" -> {
            val a = if (p < 0.3f) p / 0.3f else 1f - (p - 0.3f) / 0.7f
            Quadro(dx = -4f * p, dy = mistura(6f, -12f, p), alfa = a.coerceIn(0f, 1f))
        }
        "cair" -> {
            val a = if (p < 0.3f) p / 0.3f else 1f - (p - 0.3f) / 0.7f
            Quadro(dy = mistura(-6f, 42f, p), giro = 180f * p, alfa = a.coerceIn(0f, 1f))
        }
        else -> pico(p).let { Quadro(dy = -7f * it, giro = 6f * it) }   // flutuar (tp-flutua)
    }
}

/** Corrida: o motivo inteiro corre (tp-correr, 1,3 s): 35% (6, -5, -10°), 75% (-4, 2), depois volta. */
internal fun quadroCorrida(ms: Float): Quadro {
    val ciclo = 1300f
    if (ms < 0f || ms >= TemposTema.CICLOS * ciclo) return Quadro()
    val p = (ms % ciclo) / ciclo
    return when {
        p < 0.35f -> { val k = suave(p / 0.35f); Quadro(dx = 6f * k, dy = -5f * k, giro = -10f * k) }
        p < 0.75f -> { val k = suave((p - 0.35f) / 0.40f); Quadro(dx = mistura(6f, -4f, k), dy = mistura(-5f, 2f, k), giro = mistura(-10f, 0f, k)) }
        else -> { val k = suave((p - 0.75f) / 0.25f); Quadro(dx = mistura(-4f, 0f, k), dy = mistura(2f, 0f, k)) }
    }
}

private fun caixa(n: NoTema, cache: CacheTema): Rect? = when (n) {
    is NoTema.Grupo -> cache.caixas.getOrPut(n) { n.c.mapNotNull { caixa(it, cache) }.reduceOrNull { a, b -> a.union(b) } ?: Rect.Zero }
    is NoTema.Caminho -> cache.caminhos.getOrPut(n.d) { PathParser().parsePathString(n.d).toPath() }.getBounds()
    is NoTema.Circulo -> Rect(n.cx - n.r, n.cy - n.r, n.cx + n.r, n.cy + n.r)
    is NoTema.Elipse -> Rect(n.cx - n.rx, n.cy - n.ry, n.cx + n.rx, n.cy + n.ry)
    is NoTema.Retangulo -> Rect(n.x, n.y, n.x + n.w, n.y + n.h)
}

private fun Rect.union(o: Rect) = Rect(minOf(left, o.left), minOf(top, o.top), maxOf(right, o.right), maxOf(bottom, o.bottom))

/**
 * Desenha uma árvore de nós do tema. [ms] é o tempo desde que o cartão apareceu (null = parado); [corAtual] resolve "currentColor";
 * [fase] anima o traço pontilhado do grafismo (offset do tracejado), null = parado.
 */
internal fun DrawScope.desenharTema(
    nos: List<NoTema>, cache: CacheTema, ms: Float?, corAtual: Color, tema: String,
    alfa: Float = 1f, pulso: Boolean = false, fase: Float? = null,
) {
    for (n in nos) when (n) {
        is NoTema.Grupo -> {
            val q = if (ms != null && (n.anim != null || pulso)) {
                quadroDaAnimacao(n.anim, ms - n.delay, TemposTema.ciclo(n.anim, pulso), pulso)
            } else Quadro()
            val c = caixa(n, cache) ?: Rect.Zero
            val centro = Offset(c.center.x, c.center.y)
            withTransform({
                if (n.tx != null) translate(n.tx, n.ty ?: 0f)
                if (n.s != null) scale(n.s, n.s, pivot = Offset.Zero)
                n.r?.let { rotate(it.first, Offset(it.second, it.third)) }
                if (q.dx != 0f || q.dy != 0f) translate(q.dx, q.dy)
                if (q.giro != 0f) rotate(q.giro, centro)
                if (q.escala != 1f) scale(q.escala, q.escala, pivot = centro)
            }) { desenharTema(n.c, cache, ms, corAtual, tema, alfa * q.alfa, pulso, fase) }
        }
        is NoTema.Caminho -> {
            val p = cache.caminhos.getOrPut(n.d) { PathParser().parsePathString(n.d).toPath() }
            val o = (n.o ?: 1f) * alfa
            resolver(n.fill, corAtual)?.let { drawPath(p, it, alpha = o) }
            resolver(n.stroke, corAtual)?.let {
                val efeito = n.da?.takeIf { d -> d.size >= 2 }?.let { d -> PathEffect.dashPathEffect(d.toFloatArray(), fase ?: 0f) }
                drawPath(p, it, alpha = o, style = Stroke(width = n.w ?: 1f, cap = if (n.cap == "round") StrokeCap.Round else StrokeCap.Butt, pathEffect = efeito))
            }
        }
        is NoTema.Circulo -> {
            val o = (n.o ?: 1f) * alfa
            resolver(n.fill, corAtual)?.let { drawCircle(it, n.r, Offset(n.cx, n.cy), alpha = o) }
            resolver(n.stroke, corAtual)?.let { drawCircle(it, n.r, Offset(n.cx, n.cy), alpha = o, style = Stroke(width = n.w ?: 1f)) }
        }
        is NoTema.Elipse -> {
            val o = (n.o ?: 1f) * alfa
            resolver(n.fill, corAtual)?.let { drawOval(it, Offset(n.cx - n.rx, n.cy - n.ry), Size(n.rx * 2, n.ry * 2), alpha = o) }
            resolver(n.stroke, corAtual)?.let { drawOval(it, Offset(n.cx - n.rx, n.cy - n.ry), Size(n.rx * 2, n.ry * 2), alpha = o, style = Stroke(width = n.w ?: 1f)) }
        }
        is NoTema.Retangulo -> resolver(n.fill, corAtual)?.let { drawRoundRect(it, Offset(n.x, n.y), Size(n.w, n.h), CornerRadius(n.rx, n.rx), alpha = (n.o ?: 1f) * alfa) }
    }
}

private fun resolver(s: String?, atual: Color): Color? = when {
    s == null || s == "none" -> null
    s == "currentColor" -> atual
    else -> corDeHex(s)
}

/** Posts cujo motivo já se animou nesta sessão do app: voltar a rolar até ele não repete o movimento. Limitado para não crescer. */
internal object TemasJaAnimados {
    private val vistos = object : LinkedHashMap<String, Unit>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Unit>?) = size > 200
    }
    @Synchronized fun jaFoi(chave: String): Boolean = vistos.containsKey(chave)
    @Synchronized fun marcar(chave: String) { vistos[chave] = Unit }
}

/**
 * Motivo animado do tema, no canto superior direito do cartão. Decoração: fora da acessibilidade e sem tratar toque.
 * Com "Remover animações" ou animações do sistema desligadas, fica parado.
 */
@Composable
fun MotivoTemaPost(tema: TemaPostArte, chaveAnimacao: String, tamanho: Dp, modifier: Modifier = Modifier) {
    val movimento = movimentoPermitido()
    val cache = remember { CacheTema() }
    val tempo = remember(chaveAnimacao) { Animatable(if (movimento && !TemasJaAnimados.jaFoi(chaveAnimacao)) 0f else TemposTema.TOTAL_MS) }
    LaunchedEffect(chaveAnimacao, movimento) {
        if (movimento && tempo.value < TemposTema.TOTAL_MS) {
            TemasJaAnimados.marcar(chaveAnimacao)
            tempo.animateTo(TemposTema.TOTAL_MS, tween((TemposTema.TOTAL_MS - tempo.value).toInt(), easing = LinearEasing))
        }
    }
    val parado = !movimento || tempo.value >= TemposTema.TOTAL_MS
    Canvas(modifier.then(Modifier.size(tamanho))) {
        val k = size.width / 100f
        withTransform({ scale(k, k, pivot = Offset.Zero) }) {
            val ms = if (parado) null else tempo.value
            if (tema.id == "corrida" && ms != null) {
                val q = quadroCorrida(ms)
                withTransform({
                    translate(q.dx, q.dy)
                    rotate(q.giro, Offset(50f, 50f))
                }) { desenharTema(tema.motivo, cache, ms, Color.Unspecified, tema.id) }
            } else {
                desenharTema(tema.motivo, cache, ms, Color.Unspecified, tema.id, pulso = tema.id == "musica")
            }
        }
    }
}

/**
 * Grafismo de fundo (cor do tema em baixa opacidade), esticado no canto superior direito do cartão, como na web
 * (viewBox 250×124, `preserveAspectRatio="none"`). O traço pontilhado corre por dois ciclos de 2 s quando o cartão aparece.
 */
@Composable
fun GrafismoTemaPost(tema: TemaPostArte, cor: Color, chaveAnimacao: String, modifier: Modifier = Modifier) {
    val movimento = movimentoPermitido()
    val cache = remember { CacheTema() }
    val fase = remember(chaveAnimacao) { Animatable(if (movimento && !TemasJaAnimados.jaFoi("g:$chaveAnimacao")) 0f else 1f) }
    LaunchedEffect(chaveAnimacao, movimento) {
        if (movimento && fase.value < 1f) {
            TemasJaAnimados.marcar("g:$chaveAnimacao")
            fase.animateTo(1f, tween(4000, easing = LinearEasing))
        }
    }
    Canvas(modifier) {
        val sx = size.width / 250f
        val sy = size.height / 124f
        // tp-traco: 2 ciclos de 2 s; a cada ciclo o deslocamento do tracejado vai de 46 a 0.
        val ms = fase.value * 4000f
        val fasePontilhado = if (!movimento || fase.value >= 1f) null else 46f * (1f - ((ms % 2000f) / 2000f))
        withTransform({ scale(sx, sy, pivot = Offset.Zero) }) {
            desenharTema(tema.grafismo, cache, null, cor, tema.id, alfa = tema.grafismoOpacidade, fase = fasePontilhado)
        }
    }
}

/** Ícone linear do selo (24×24, traço 1,8) na cor do tema. */
@Composable
fun IconeSeloTema(tema: TemaPostArte, cor: Color, tamanho: Dp, modifier: Modifier = Modifier) {
    val caminho = remember(tema.id) { PathParser().parsePathString(tema.selo).toPath() }
    Canvas(modifier.then(Modifier.size(tamanho))) {
        val k = size.width / 24f
        withTransform({ scale(k, k, pivot = Offset.Zero) }) {
            drawPath(caminho, cor, style = Stroke(width = 1.8f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}
