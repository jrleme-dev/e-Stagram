package br.com.jrlemedev.estagram.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import br.com.jrlemedev.estagram.EstagramApp
import br.com.jrlemedev.estagram.ui.EstagramTema
import br.com.jrlemedev.estagram.ui.TelaConfigurarWidget

/**
 * Tela que o Android abre ao adicionar (ou reconfigurar) o widget. É exportada porque quem a abre é o app da tela inicial;
 * por isso o id recebido só vale se for de um widget nosso, e nada muda sem a pessoa tocar em salvar.
 */
class ConfigurarWidgetActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        val resposta = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        // Sair sem confirmar = o Android descarta o widget que estava sendo criado.
        setResult(RESULT_CANCELED, resposta)
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID || !WidgetsNaTela.ehNosso(this, id)) { finish(); return }
        val app = application as EstagramApp
        setContent {
            EstagramTema(app.tema.ler()) {
                TelaConfigurarWidget(
                    logado = app.widgets.usuarioAtual != null,
                    atual = app.widgets.config(id),
                    aoSalvar = { aba, ocultar -> if (app.widgets.configurar(id, aba, ocultar)) setResult(RESULT_OK, resposta); finish() },
                    aoEntrar = { startActivity(DestinoWidget.intent(this, null)); finish() },
                    aoCancelar = ::finish,
                )
            }
        }
    }

    companion object {
        fun intent(contexto: Context, id: Int): Intent = Intent(contexto, ConfigurarWidgetActivity::class.java)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
}
