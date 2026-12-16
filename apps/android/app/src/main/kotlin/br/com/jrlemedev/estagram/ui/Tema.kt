package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramDarkColors as D
import br.com.jrlemedev.estagram.design.EstagramLightColors as L

/** Tokens semânticos usados nas telas. Nenhuma cor literal fora de packages/design-tokens. */
@Immutable
class Cores(
    val bgCanvas: Color, val bgSurface: Color, val bgRaised: Color,
    val textPrimary: Color, val textSecondary: Color, val textMuted: Color,
    val borderSubtle: Color, val borderControl: Color,
    val actionPrimary: Color, val actionOnPrimary: Color, val actionLink: Color,
    val statusError: Color, val socialLike: Color, val statusSuccess: Color,
    /** Degradê da marca (avatar, logotipo) e do contorno de destaque; vêm dos tokens. */
    val marca: List<Color>, val bordaDegrade: List<Color>,
)

private val CoresClaras = Cores(
    L.bgCanvas, L.bgSurface, L.bgRaised, L.textPrimary, L.textSecondary, L.textMuted,
    L.borderSubtle, L.borderControl, L.actionPrimary, L.actionOnPrimary, L.actionLink, L.statusError, L.socialLike, L.statusSuccess,
    EstagramBrand.gradient, EstagramBrand.borderGradientLight,
)
private val CoresEscuras = Cores(
    D.bgCanvas, D.bgSurface, D.bgRaised, D.textPrimary, D.textSecondary, D.textMuted,
    D.borderSubtle, D.borderControl, D.actionPrimary, D.actionOnPrimary, D.actionLink, D.statusError, D.socialLike, D.statusSuccess,
    EstagramBrand.gradient, EstagramBrand.borderGradientDark,
)

val LocalCores = staticCompositionLocalOf { CoresClaras }

@Composable
fun EstagramTema(conteudo: @Composable () -> Unit) {
    val escuro = isSystemInDarkTheme()
    val c = if (escuro) CoresEscuras else CoresClaras
    val esquema = if (escuro) {
        darkColorScheme(
            primary = c.actionPrimary, onPrimary = c.actionOnPrimary, background = c.bgCanvas, onBackground = c.textPrimary,
            surface = c.bgSurface, onSurface = c.textPrimary, surfaceVariant = c.bgRaised, onSurfaceVariant = c.textSecondary,
            outline = c.borderControl, outlineVariant = c.borderSubtle, error = c.statusError,
        )
    } else {
        lightColorScheme(
            primary = c.actionPrimary, onPrimary = c.actionOnPrimary, background = c.bgCanvas, onBackground = c.textPrimary,
            surface = c.bgSurface, onSurface = c.textPrimary, surfaceVariant = c.bgRaised, onSurfaceVariant = c.textSecondary,
            outline = c.borderControl, outlineVariant = c.borderSubtle, error = c.statusError,
        )
    }
    androidx.compose.runtime.CompositionLocalProvider(LocalCores provides c) {
        MaterialTheme(colorScheme = esquema, content = conteudo)
    }
}
