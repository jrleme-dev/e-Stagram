package br.com.jrlemedev.estagram.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context

/** Ponte com o Android: quais widgets do e-Stagram estão na tela inicial. */
object WidgetsNaTela {
    private fun componente(contexto: Context) = ComponentName(contexto.packageName, "br.com.jrlemedev.estagram.widget.ReceptorWidget")

    fun ids(contexto: Context): Set<Int> = try {
        AppWidgetManager.getInstance(contexto)?.getAppWidgetIds(componente(contexto))?.toSet().orEmpty()
    } catch (_: Exception) { emptySet() } // aparelho sem suporte a widgets

    /** A aparência entra na fatia 71b; até lá não há widget para redesenhar. */
    @Suppress("UNUSED_PARAMETER")
    fun redesenhar(contexto: Context) = Unit
}
