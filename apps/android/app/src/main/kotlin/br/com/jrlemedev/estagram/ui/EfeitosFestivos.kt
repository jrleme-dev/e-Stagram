package br.com.jrlemedev.estagram.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramArtes
import br.com.jrlemedev.estagram.festivos.AtributosVisuais
import br.com.jrlemedev.estagram.festivos.EstadoBotao
import br.com.jrlemedev.estagram.festivos.EstadoVisual
import br.com.jrlemedev.estagram.festivos.Etapa
import br.com.jrlemedev.estagram.festivos.TelaPrevia

/**
 * Efeitos decorativos dos temas festivos (ticket 51e), lado Android. A regra (o que aparece quando) está em
 * festivos/EstadoVisual.kt e é testada em JVM; aqui só se desenha. Nenhum efeito muda tamanho, posição ou área de toque:
 * tudo é desenho por cima ou por trás, com cores dos tokens do tema.
 */

/** Atributos visuais em vigor (tema efetivo, decoração e movimento). Sem controle (prévia isolada) = tudo desligado. */
@Composable
fun atributosVisuais(): AtributosVisuais = LocalControleFestivo.current?.visual ?: AtributosVisuais(null, null, false)

/** Há movimento permitido? Respeita "Remover animações" do app e a escala de animações do sistema. */
@Composable
fun movimentoPermitido(): Boolean {
    val a = atributosVisuais()
    val contexto = LocalContext.current
    val sistema = remember { Settings.Global.getFloat(contexto.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
    return sistema && !a.quieto
}

/** Quanto do cartão fica reservado à direita para o motivo (48 dp + folga; 40 dp em telas estreitas), 0 sem motivo. */
val LocalMotivoCartao = compositionLocalOf { false }

@Composable
fun reservaMotivo(): Dp = if (LocalMotivoCartao.current) 52.dp else 0.dp

/** Linha do cartão: 1 dp, mistura de 42% do destaque sobre a superfície (como --fe-linha da web); sem decoração, a borda padrão. */
@Composable
fun linhaDoCartao(): Color {
    val c = LocalCores.current
    return if (atributosVisuais().efeitos != null) lerp(c.bgSurface, c.accentDestaque, 0.42f) else c.borderSubtle
}

private val SemMotivo = setOf("trabalhador", "junina")

/**
 * Filete de 2 dp no degradê de borda do tema. [inset] recua nas pontas (cartões); [naBase] desenha embaixo (campos e topo).
 * Só aparece com "Efeitos decorativos" ligados.
 */
@Composable
fun Modifier.fileteFestivo(inset: Dp = 0.dp, naBase: Boolean = false, espessura: Dp = 2.dp): Modifier {
    if (atributosVisuais().efeitos == null) return this
    val cores = LocalCores.current.bordaDegrade
    if (cores.size < 2) return this
    return this.drawWithContent {
        drawContent()
        val i = inset.toPx()
        val e = espessura.toPx()
        val largura = (size.width - 2 * i).coerceAtLeast(0f)
        if (largura > 0f) {
            val y = if (naBase) size.height - e else 0f
            drawRect(Brush.horizontalGradient(cores, startX = i, endX = i + largura), Offset(i, y), Size(largura, e))
        }
    }
}

/** Motivo do cartão de destaque (Agenda e Evento): traço de 48 dp no canto, 18% de opacidade, só Etapa 2 e só em festa com motivo. */
@Composable
fun Modifier.motivoFestivo(): Modifier {
    val a = atributosVisuais()
    val id = a.festivo ?: return this
    if (a.efeitos != Etapa.DOIS || id in SemMotivo) return this
    val d = EstagramArtes.todas[id]?.cartao ?: return this
    val cor = LocalCores.current.accentDestaque
    val caminho = remember(d) { PathParser().parsePathString(d).toPath() }
    return this.drawWithContent {
        drawContent()
        val lado = 48.dp.toPx()
        val k = lado / 32f
        translate(left = size.width - lado - 10.dp.toPx(), top = 11.dp.toPx()) {
            scale(k, k, pivot = Offset.Zero) {
                drawPath(caminho, cor, alpha = 0.18f, style = Stroke(width = 2.5f, join = StrokeJoin.Round))
            }
        }
    }
}

/** Faixa de 10 dp no topo da barra: guirlanda (Natal) ou bandeirinhas (Crianças e Junina), ladrilho de 100 x 10, só Etapa 2. */
@Composable
fun Modifier.faixaSuperiorFestiva(): Modifier {
    val a = atributosVisuais()
    val id = a.festivo ?: return this
    if (a.efeitos != Etapa.DOIS) return this
    val nos = EstagramArtes.todas[id]?.tira ?: return this
    val cache = remember { CacheArte() }
    return this.drawWithContent {
        drawContent()
        val alto = 10.dp.toPx()
        val k = alto / 10f
        val ladrilho = 100f * k
        clipRect(0f, 0f, size.width, alto) {
            var x = 0f
            while (x < size.width) {
                translate(left = x, top = 0f) { scale(k, k, pivot = Offset.Zero) { desenharArte(nos, cache, null) } }
                x += ladrilho
            }
        }
    }
}

/**
 * Enfeite da ação principal da tela (gorro, ovo, etc.): 29 dp, deslocado -8 dp / -12 dp no canto do botão. [estado] diz se o
 * botão está ativo; desabilitado, carregando, em confirmação e destrutivo não mostram o enfeite. Decorativo para o leitor de tela.
 * Chamar dentro de um Box com o botão; ocupa só o desenho, sem mudar o layout.
 */
@Composable
fun EnfeiteBotao(estado: EstadoBotao, tela: TelaPrevia, modifier: Modifier = Modifier) {
    val a = atributosVisuais()
    if (!EstadoVisual.partes(a, tela, estado).enfeite) return
    val nos = EstagramArtes.todas[a.festivo]?.botao ?: return
    val cache = remember { CacheArte() }
    Canvas(modifier.offset(x = (-8).dp, y = (-12).dp).size(29.dp).clearAndSetSemantics { }) {
        scale(size.width / 32f, size.width / 32f, pivot = Offset.Zero) { desenharArte(nos, cache, null) }
    }
}

/**
 * Brilho do ornamento do logotipo: 2 ciclos de 1.050 ms, uma vez por abertura elegível (Etapa 2, sem "Remover animações").
 * Devolve a intensidade de 0 a 1 do instante. Recomposição, rolagem e atualização comum não reiniciam a animação.
 */
@Composable
fun intensidadeDoBrilho(): Float {
    val controle = LocalControleFestivo.current ?: return 0f
    val a = controle.visual
    val permitido = movimentoPermitido() && EstadoVisual.partes(a, TelaPrevia.FEED, EstadoBotao.ATIVO).brilho
    val progresso = remember { Animatable(0f) }
    val abertura = controle.abertura
    LaunchedEffect(abertura, permitido, a.festivo) {
        if (permitido && a.festivo != null && controle.brilhoPendente()) {
            controle.aberturaExecutada = abertura
            repeat(2) {
                progresso.snapTo(0f)
                progresso.animateTo(0.5f, tween(525, easing = FastOutSlowInEasing))
                progresso.animateTo(1f, tween(525, easing = FastOutSlowInEasing))
            }
            progresso.snapTo(0f)
        } else progresso.snapTo(0f)
    }
    // 0 → 0,5 → 1 vira 0 → 1 → 0.
    val p = progresso.value
    return if (p <= 0.5f) p * 2f else (1f - p) * 2f
}

/** Halo do brilho atrás do ornamento (equivale ao drop-shadow da web): círculo suave na cor de destaque. */
fun DrawScope.desenharHalo(cor: Color, intensidade: Float) {
    if (intensidade <= 0f) return
    val r = size.minDimension * (0.55f + 0.15f * intensidade)
    drawCircle(Brush.radialGradient(listOf(cor.copy(alpha = 0.55f * intensidade), Color.Transparent), center = center, radius = r), r, center)
}

/** Cores dos campos de texto: com decoração, borda na cor do link e fundo de seleção (erro continua pela cor de erro). */
@Composable
fun coresCampo(): androidx.compose.material3.TextFieldColors {
    val c = LocalCores.current
    if (atributosVisuais().efeitos == null) return androidx.compose.material3.OutlinedTextFieldDefaults.colors()
    return androidx.compose.material3.OutlinedTextFieldDefaults.colors(
        unfocusedBorderColor = c.actionLink, focusedBorderColor = c.actionLink,
        unfocusedContainerColor = c.selection, focusedContainerColor = c.selection,
    )
}
