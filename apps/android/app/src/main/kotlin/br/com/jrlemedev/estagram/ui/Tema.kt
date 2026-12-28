package br.com.jrlemedev.estagram.ui

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramDarkColors as D
import br.com.jrlemedev.estagram.design.EstagramLightColors as L
import br.com.jrlemedev.estagram.design.EstagramRadius

/** Tokens semânticos usados nas telas. Nenhuma cor literal fora de packages/design-tokens. */
@Immutable
class Cores(
    val bgCanvas: Color, val bgSurface: Color, val bgRaised: Color,
    val textPrimary: Color, val textSecondary: Color, val textMuted: Color,
    val borderSubtle: Color, val borderControl: Color,
    val actionPrimary: Color, val actionHover: Color, val actionOnPrimary: Color, val actionLink: Color, val focusRing: Color,
    val accentInfo: Color, val statusError: Color, val socialLike: Color, val statusSuccess: Color, val statusWarning: Color,
    /** Fundo do item selecionado, do avatar tonal e das bolhas de destaque (primaryContainer). */
    val selection: Color,
    /** Aba ativa e selo de contagem: no padrão é o link; num tema festivo vem da paleta. */
    val accentDestaque: Color,
    /** Degradê da marca (logotipo) e do contorno de destaque; vêm dos tokens. A V2 reserva o degradê à marca. */
    val marca: List<Color>, val bordaDegrade: List<Color>,
)

private val CoresClaras = Cores(
    L.bgCanvas, L.bgSurface, L.bgRaised, L.textPrimary, L.textSecondary, L.textMuted,
    L.borderSubtle, L.borderControl, L.actionPrimary, L.actionHover, L.actionOnPrimary, L.actionLink, L.focusRing,
    L.accentInfo, L.statusError, L.socialLike, L.statusSuccess, L.statusWarning, L.selection, L.accentDestaque,
    EstagramBrand.gradient, EstagramBrand.borderGradientLight,
)
private val CoresEscuras = Cores(
    D.bgCanvas, D.bgSurface, D.bgRaised, D.textPrimary, D.textSecondary, D.textMuted,
    D.borderSubtle, D.borderControl, D.actionPrimary, D.actionHover, D.actionOnPrimary, D.actionLink, D.focusRing,
    D.accentInfo, D.statusError, D.socialLike, D.statusSuccess, D.statusWarning, D.selection, D.accentDestaque,
    EstagramBrand.gradient, EstagramBrand.borderGradientDark,
)

/** Aplica a paleta de um tema festivo (só o que ela pode trocar: fundo, destaque, link, foco, marca e borda; nunca botão, erro, sucesso ou texto). */
private fun Cores.comPaleta(p: br.com.jrlemedev.estagram.design.PaletaFestiva) = Cores(
    p.bgCanvas, bgSurface, p.bgRaised, textPrimary, textSecondary, textMuted, borderSubtle, borderControl,
    actionPrimary, actionHover, actionOnPrimary, p.actionLink, p.focusRing,
    accentInfo, statusError, socialLike, statusSuccess, statusWarning, p.selection, p.accentDestaque, p.marca, p.bordaDegrade,
)

val LocalCores = staticCompositionLocalOf { CoresClaras }

/** Aparência escura em vigor (a cor de cada tema de post tem versão clara e escura). */
val LocalEscuro = staticCompositionLocalOf { false }

/** Tema festivo em vigor (null = padrão). A faixa e o ornamento do logotipo leem daqui. */
val LocalFestivo = staticCompositionLocalOf<br.com.jrlemedev.estagram.festivos.FestivoDoDia?> { null }

/** Escolha de tema da pessoa (UI-UX Android v2.0, Aparência). SISTEMA segue o aparelho, como antes. */
enum class ModoTema(val rotulo: String, val chave: String) {
    SISTEMA("Sistema", "sistema"), ESCURO("Escuro", "escuro"), CLARO("Claro", "claro");
    companion object { fun de(chave: String?) = entries.firstOrNull { it.chave == chave } ?: SISTEMA }
}

/** Guarda só a escolha de tema (não é dado pessoal; fica fora do backup pelas regras de extração). */
class PreferenciaTema(contexto: Context) {
    private val prefs = contexto.getSharedPreferences("aparencia", Context.MODE_PRIVATE)
    fun ler(): ModoTema = ModoTema.de(prefs.getString(CHAVE, null))
    fun salvar(modo: ModoTema) { prefs.edit().putString(CHAVE, modo.chave).apply() }
    private companion object { const val CHAVE = "tema_v1" }
}

/** Modo atual e como trocá-lo; as preferências leem daqui. */
@Immutable
class ControleTema(val modo: ModoTema, val alterar: (ModoTema) -> Unit)

val LocalControleTema = compositionLocalOf { ControleTema(ModoTema.SISTEMA) { } }

/** Escala tipográfica da proposta (sp, com altura de linha própria; segue a escala de fonte do sistema). */
private fun estilo(tamanho: Int, linha: Int, peso: Int, espaco: Float = 0f) = TextStyle(
    fontFamily = FontFamily.Default, fontSize = tamanho.sp, lineHeight = linha.sp, fontWeight = FontWeight(peso), letterSpacing = espaco.sp,
)

private val Tipografia = Typography(
    displayLarge = estilo(30, 38, 750, -0.4f), displayMedium = estilo(30, 38, 750, -0.4f), displaySmall = estilo(29, 37, 750, -0.4f),
    headlineLarge = estilo(29, 37, 750, -0.4f), headlineMedium = estilo(24, 32, 750, -0.4f), headlineSmall = estilo(24, 32, 750, -0.3f),
    titleLarge = estilo(20, 28, 700, -0.2f), titleMedium = estilo(18, 26, 700, -0.1f), titleSmall = estilo(15, 22, 650),
    bodyLarge = estilo(16, 24, 400), bodyMedium = estilo(14, 21, 400), bodySmall = estilo(12, 18, 400),
    labelLarge = estilo(14, 21, 650), labelMedium = estilo(12, 18, 600), labelSmall = estilo(11, 16, 600),
)

/** Raios: 8 compacto, 12 campo e botão, 16 card, 24 sheet (tokens de raio). */
private val Formas = Shapes(
    extraSmall = RoundedCornerShape(EstagramRadius.sm.dp), small = RoundedCornerShape(EstagramRadius.sm.dp),
    medium = RoundedCornerShape(EstagramRadius.md.dp), large = RoundedCornerShape(EstagramRadius.lg.dp),
    extraLarge = RoundedCornerShape(EstagramRadius.xl.dp),
)

@Composable
fun EstagramTema(
    modo: ModoTema = ModoTema.SISTEMA, aoAlterarModo: (ModoTema) -> Unit = { },
    festivo: br.com.jrlemedev.estagram.festivos.FestivoDoDia? = null, conteudo: @Composable () -> Unit,
) {
    val escuro = when (modo) { ModoTema.SISTEMA -> isSystemInDarkTheme(); ModoTema.ESCURO -> true; ModoTema.CLARO -> false }
    val base = if (escuro) CoresEscuras else CoresClaras
    val c = if (festivo == null) base else base.comPaleta(if (escuro) festivo.data.escuro else festivo.data.claro)
    // Todos os papéis do Material usados por padrão ficam mapeados para os tokens (sem tons fora da identidade).
    val esquema = if (escuro) {
        darkColorScheme(
            primary = c.actionPrimary, onPrimary = c.actionOnPrimary, primaryContainer = c.selection, onPrimaryContainer = c.actionLink,
            secondary = c.actionLink, onSecondary = c.bgCanvas, secondaryContainer = c.selection, onSecondaryContainer = c.actionLink,
            tertiary = c.accentInfo, onTertiary = c.bgCanvas, tertiaryContainer = c.bgRaised, onTertiaryContainer = c.accentInfo,
            background = c.bgCanvas, onBackground = c.textPrimary, surface = c.bgSurface, onSurface = c.textPrimary,
            surfaceVariant = c.bgRaised, onSurfaceVariant = c.textSecondary, surfaceTint = c.actionPrimary,
            surfaceContainerLowest = c.bgCanvas, surfaceContainerLow = c.bgSurface, surfaceContainer = c.bgSurface,
            surfaceContainerHigh = c.bgRaised, surfaceContainerHighest = c.bgRaised,
            outline = c.borderControl, outlineVariant = c.borderSubtle,
            error = c.statusError, onError = c.bgCanvas, errorContainer = c.bgRaised, onErrorContainer = c.statusError,
            inverseSurface = c.textPrimary, inverseOnSurface = c.bgCanvas, inversePrimary = c.actionLink, scrim = Color.Black,
        )
    } else {
        lightColorScheme(
            primary = c.actionPrimary, onPrimary = c.actionOnPrimary, primaryContainer = c.selection, onPrimaryContainer = c.actionLink,
            secondary = c.actionLink, onSecondary = c.actionOnPrimary, secondaryContainer = c.selection, onSecondaryContainer = c.actionLink,
            tertiary = c.accentInfo, onTertiary = c.actionOnPrimary, tertiaryContainer = c.bgRaised, onTertiaryContainer = c.accentInfo,
            background = c.bgCanvas, onBackground = c.textPrimary, surface = c.bgSurface, onSurface = c.textPrimary,
            surfaceVariant = c.bgRaised, onSurfaceVariant = c.textSecondary, surfaceTint = c.actionPrimary,
            surfaceContainerLowest = c.bgSurface, surfaceContainerLow = c.bgSurface, surfaceContainer = c.bgSurface,
            surfaceContainerHigh = c.bgRaised, surfaceContainerHighest = c.bgRaised,
            outline = c.borderControl, outlineVariant = c.borderSubtle,
            error = c.statusError, onError = c.actionOnPrimary, errorContainer = c.bgRaised, onErrorContainer = c.statusError,
            inverseSurface = c.textPrimary, inverseOnSurface = c.bgCanvas, inversePrimary = c.actionLink, scrim = Color.Black,
        )
    }
    // Ícones das barras do sistema acompanham o tema escolhido (que pode diferir do tema do aparelho).
    val visao = androidx.compose.ui.platform.LocalView.current
    if (!visao.isInEditMode) {
        androidx.compose.runtime.SideEffect {
            val janela = (visao.context as? android.app.Activity)?.window
            if (janela != null) {
                val ctl = androidx.core.view.WindowCompat.getInsetsController(janela, visao)
                ctl.isAppearanceLightStatusBars = !escuro
                ctl.isAppearanceLightNavigationBars = !escuro
            }
        }
    }
    androidx.compose.runtime.CompositionLocalProvider(LocalCores provides c, LocalEscuro provides escuro, LocalFestivo provides festivo, LocalControleTema provides ControleTema(modo, aoAlterarModo)) {
        MaterialTheme(colorScheme = esquema, typography = Tipografia, shapes = Formas, content = conteudo)
    }
}
