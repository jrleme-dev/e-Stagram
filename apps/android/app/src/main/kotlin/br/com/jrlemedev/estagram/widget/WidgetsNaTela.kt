package br.com.jrlemedev.estagram.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Ponte com o Android: quais widgets do e-Stagram estão na tela inicial, redesenhar e pedir para adicionar. */
object WidgetsNaTela {
    private val escopo = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private fun componente(contexto: Context) = ComponentName(contexto, ReceptorWidget::class.java)

    fun ids(contexto: Context): Set<Int> = try {
        AppWidgetManager.getInstance(contexto)?.getAppWidgetIds(componente(contexto))?.toSet().orEmpty()
    } catch (_: Exception) { emptySet() } // aparelho sem suporte a widgets

    /** O id veio de fora (Intent): só vale se for de um widget deste app. */
    fun ehNosso(contexto: Context, id: Int): Boolean = try {
        AppWidgetManager.getInstance(contexto)?.getAppWidgetInfo(id)?.provider == componente(contexto)
    } catch (_: Exception) { false }

    fun redesenhar(contexto: Context) {
        val app = contexto.applicationContext
        escopo.launch { try { PainelWidget().updateAll(app) } catch (e: CancellationException) { throw e } catch (_: Exception) { } }
    }

    fun podePedir(contexto: Context): Boolean = try { AppWidgetManager.getInstance(contexto)?.isRequestPinAppWidgetSupported == true } catch (_: Exception) { false }

    /**
     * Abre a janela do Android que pergunta se a pessoa quer o widget; quem confirma é ela. Por este caminho a tela inicial não
     * abre a configuração (visto no Pixel), então o aviso de "adicionado" a abre. Precisa ser mutável porque é o Android quem
     * preenche o id do widget novo; o Intent é explícito e a tela confere o id.
     */
    fun pedir(contexto: Context): Boolean = try {
        val mutavel = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val aoAdicionar = PendingIntent.getActivity(
            contexto, 0, Intent(contexto, ConfigurarWidgetActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), mutavel or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        AppWidgetManager.getInstance(contexto)?.requestPinAppWidget(componente(contexto), null, aoAdicionar) == true
    } catch (_: Exception) { false }
}
