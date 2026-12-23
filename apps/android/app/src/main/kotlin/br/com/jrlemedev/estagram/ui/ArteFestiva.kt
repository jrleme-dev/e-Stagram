package br.com.jrlemedev.estagram.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import br.com.jrlemedev.estagram.design.NoArte
import kotlin.math.PI
import kotlin.math.sin

/** Cache dos caminhos já interpretados (o texto "d" é interpretado uma vez). */
class CacheArte { val caminhos = HashMap<String, Path>() }

/** Linha do tempo em ms desde que a faixa apareceu; [movimento] falso (animações do sistema desligadas) mostra o quadro final. */
class TempoArte(val ms: Float, val movimento: Boolean)

private fun cor(s: String?): Color? {
    if (s == null || s == "none" || !s.startsWith("#") || s.length != 7) return null
    return Color(s.substring(1).toLong(16) or 0xFF000000)
}

private const val FLUTUAR_MS = 2100f   // 2 ciclos, como a versão web
private const val BRILHAR_MS = 1600f   // 2 ciclos alternados

/** Quanto subir (em unidades do desenho) no instante [t]: sobe e desce 5 unidades, duas vezes. */
internal fun deslocamentoFlutuar(t: Float, atraso: Int): Float {
    val local = t - atraso
    if (local < 0f || local >= 2 * FLUTUAR_MS) return 0f
    val fase = (local % FLUTUAR_MS) / FLUTUAR_MS
    return -5f * sin(PI.toFloat() * fase)
}

/** Brilho: 0 = apagado (opacidade .35, escala .72), 1 = normal. Vai e volta 1 ciclo cada; depois fica normal. */
internal fun brilho(t: Float, atraso: Int): Float {
    val local = t - atraso
    if (local < 0f || local >= 2 * BRILHAR_MS) return 1f
    val fase = (local % BRILHAR_MS) / BRILHAR_MS
    val suave = (1f - kotlin.math.cos(PI.toFloat() * fase)) / 2f
    return if (local < BRILHAR_MS) suave else 1f - suave
}

/** Desenha a árvore de nós de arte (ornamento: 100x100; faixa: 360x200). */
fun DrawScope.desenharArte(nos: List<NoArte>, cache: CacheArte, tempo: TempoArte?, alfa: Float = 1f) {
    for (n in nos) when (n) {
        is NoArte.Grupo -> {
            var a = alfa
            var dy = 0f
            var esc = 1f
            val t = if (tempo != null && tempo.movimento) tempo.ms else Float.MAX_VALUE
            when (n.anim) {
                "float" -> dy = deslocamentoFlutuar(t, n.delay)
                "spark" -> { val b = brilho(t, n.delay); a *= 0.35f + 0.65f * b; esc = 0.72f + 0.28f * b }
            }
            withTransform({
                if (n.tx != null) translate(n.tx, n.ty ?: 0f)
                if (n.s != null) scale(n.s, n.s, pivot = Offset.Zero)
                n.r?.let { rotate(it.first, Offset(it.second, it.third)) }
                if (dy != 0f) translate(0f, dy)
                if (esc != 1f) scale(esc, esc, pivot = Offset.Zero)
            }) { desenharArte(n.c, cache, tempo, a) }
        }
        is NoArte.Caminho -> {
            val p = cache.caminhos.getOrPut(n.d) { PathParser().parsePathString(n.d).toPath() }
            val o = (n.o ?: 1f) * alfa
            cor(n.fill)?.let { drawPath(p, it, alpha = o) }
            cor(n.stroke)?.let { drawPath(p, it, alpha = o, style = Stroke(width = n.w ?: 1f, cap = if (n.cap == "round") StrokeCap.Round else StrokeCap.Butt)) }
        }
        is NoArte.Circulo -> {
            val o = (n.o ?: 1f) * alfa
            cor(n.fill)?.let { drawCircle(it, n.r, Offset(n.cx, n.cy), alpha = o) }
            cor(n.stroke)?.let { drawCircle(it, n.r, Offset(n.cx, n.cy), alpha = o, style = Stroke(width = n.w ?: 1f)) }
        }
        is NoArte.Elipse -> {
            cor(n.fill)?.let { drawOval(it, Offset(n.cx - n.rx, n.cy - n.ry), Size(n.rx * 2, n.ry * 2), alpha = alfa) }
            cor(n.stroke)?.let { drawOval(it, Offset(n.cx - n.rx, n.cy - n.ry), Size(n.rx * 2, n.ry * 2), alpha = alfa, style = Stroke(width = n.w ?: 1f)) }
        }
        is NoArte.Retangulo -> cor(n.fill)?.let { drawRoundRect(it, Offset(n.x, n.y), Size(n.w, n.h), CornerRadius(n.rx, n.rx), alpha = alfa) }
    }
}
