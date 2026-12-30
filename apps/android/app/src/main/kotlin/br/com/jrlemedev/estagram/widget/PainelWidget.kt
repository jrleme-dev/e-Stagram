package br.com.jrlemedev.estagram.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.ActionParameters
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import br.com.jrlemedev.estagram.EstagramApp
import br.com.jrlemedev.estagram.R
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramDarkColors
import br.com.jrlemedev.estagram.design.EstagramLightColors
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.ui.ModoTema
import br.com.jrlemedev.estagram.ui.iniciais
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Tokens do widget conforme a aparência escolhida no app; em "Sistema" quem decide é o aparelho. */
private class CoresWidget(private val modo: ModoTema) {
    private fun cor(claro: Color, escuro: Color): ColorProvider = when (modo) {
        ModoTema.SISTEMA -> ColorProvider(day = claro, night = escuro)
        ModoTema.CLARO -> ColorProvider(day = claro, night = claro)
        ModoTema.ESCURO -> ColorProvider(day = escuro, night = escuro)
    }
    val fundo = cor(EstagramLightColors.bgSurface, EstagramDarkColors.bgSurface)
    val texto = cor(EstagramLightColors.textPrimary, EstagramDarkColors.textPrimary)
    val secundario = cor(EstagramLightColors.textSecondary, EstagramDarkColors.textSecondary)
    val destaque = cor(EstagramLightColors.actionLink, EstagramDarkColors.actionLink)
    val tonal = cor(EstagramLightColors.selection, EstagramDarkColors.selection)
}

/** Widget do feed (ticket 71). Só leitura: nenhuma ação sobre posts sai daqui. */
class PainelWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val app = context.applicationContext as EstagramApp
        val widgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        val inicial = withContext(Dispatchers.IO) { app.widgets.estado(widgetId) }
        provideContent {
            // Com o widget já aberto na memória do Glance, só o que muda na composição é relido: a versão é o sinal.
            val versao by app.widgets.versao.collectAsState()
            val atualizando by app.widgets.atualizando.collectAsState()
            val estado by produceState(inicial, versao) { value = withContext(Dispatchers.IO) { app.widgets.estado(widgetId) } }
            Painel(estado, widgetId, atualizando, CoresWidget(app.tema.ler()))
        }
    }
}

/** Abaixo desta altura cabe o topo e um post só. */
private val ALTURA_LISTA = 150.dp

/** Uma linha da tela inicial (cerca de 109 dp no Pixel): o post mostra só uma linha de texto. */
private val ALTURA_MINIMA = 125.dp

/** Letra grande do aparelho: círculo das iniciais e altura mínima da lista crescem junto. */
@Composable
private fun escala(): Float = LocalContext.current.resources.configuration.fontScale.coerceIn(1f, 2f)

@Composable
private fun Painel(estado: EstadoWidget, widgetId: Int, atualizando: Boolean, c: CoresWidget) {
    val contexto = LocalContext.current
    Column(
        GlanceModifier.fillMaxSize().appWidgetBackground().background(c.fundo).cornerRadius(EstagramRadius.lg.dp)
            .padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s1.dp),
    ) {
        val lista = estado as? EstadoWidget.Lista
        Topo(lista, comBotoes = lista != null || estado == EstadoWidget.Desatualizado, atualizando, c)
        when (estado) {
            EstadoWidget.Entrar -> Aviso("Entre no e-Stagram para ver os posts", c, DestinoWidget.intent(contexto, null))
            EstadoWidget.Configurar -> Aviso("Toque para configurar", c, ConfigurarWidgetActivity.intent(contexto, widgetId))
            EstadoWidget.Desatualizado -> Aviso("Abra o e-Stagram para atualizar", c, DestinoWidget.intent(contexto, null))
            is EstadoWidget.Lista -> when {
                estado.linhas.isEmpty() -> Aviso("Nenhum post por aqui ainda", c, DestinoWidget.intent(contexto, DestinoWidget.Feed(estado.aba)))
                LocalSize.current.height < ALTURA_LISTA * escala() -> Linha(estado.linhas.first(), c, compacta = LocalSize.current.height < ALTURA_MINIMA * escala())
                else -> LazyColumn(GlanceModifier.fillMaxSize()) { items(estado.linhas) { Linha(it, c) } }
            }
        }
    }
}

@Composable
private fun Topo(lista: EstadoWidget.Lista?, comBotoes: Boolean, atualizando: Boolean, c: CoresWidget) {
    val contexto = LocalContext.current
    val titulo = if (lista == null) "e-Stagram" else "e-Stagram · ${lista.aba.rotulo}"
    val situacao = if (atualizando) "Atualizando…" else lista?.atualizado
    Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(
            GlanceModifier.defaultWeight().clickable(actionStartActivity(DestinoWidget.intent(contexto, lista?.let { DestinoWidget.Feed(it.aba) })))
                .semantics { contentDescription = listOfNotNull("Abrir $titulo", situacao).joinToString(". ") },
        ) {
            Text(titulo, style = TextStyle(color = c.destaque, fontSize = 15.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            if (situacao != null) Text(situacao, style = TextStyle(color = c.secundario, fontSize = 11.sp), maxLines = 1)
        }
        if (comBotoes) {
            Botao(R.drawable.ic_widget_atualizar, "Atualizar", GlanceModifier.clickable(actionRunCallback<AcaoAtualizarWidget>()), c)
            Botao(R.drawable.ic_widget_mais, "Publicar", GlanceModifier.clickable(actionStartActivity(DestinoWidget.intent(contexto, DestinoWidget.Publicar))), c)
        }
    }
}

@Composable
private fun Botao(icone: Int, descricao: String, toque: GlanceModifier, c: CoresWidget) {
    Box(toque.size(EstagramBrand.targetDp.dp), contentAlignment = Alignment.Center) {
        Image(ImageProvider(icone), descricao, GlanceModifier.size(24.dp), colorFilter = ColorFilter.tint(c.destaque))
    }
}

@Composable
private fun Aviso(texto: String, c: CoresWidget, intent: Intent) {
    Box(GlanceModifier.fillMaxSize().clickable(actionStartActivity(intent)), contentAlignment = Alignment.Center) {
        Text(texto, style = TextStyle(color = c.texto, fontSize = 14.sp, textAlign = TextAlign.Center), maxLines = 3)
    }
}

@Composable
private fun Linha(l: LinhaWidget, c: CoresWidget, compacta: Boolean = false) {
    val contexto = LocalContext.current
    Row(
        GlanceModifier.fillMaxWidth().padding(vertical = if (compacta) EstagramSpacing.s1.dp else EstagramSpacing.s2.dp)
            .clickable(actionStartActivity(DestinoWidget.intent(contexto, DestinoWidget.Post(l.id))))
            .semantics { contentDescription = l.descricao },
    ) {
        if (l.iniciaisDe != null) {
            Box(GlanceModifier.size(32.dp * escala()).background(c.tonal).cornerRadius(EstagramSpacing.s4.dp * escala()), contentAlignment = Alignment.Center) {
                Text(iniciais(l.iniciaisDe), style = TextStyle(color = c.destaque, fontSize = 12.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            }
            Spacer(GlanceModifier.width(EstagramSpacing.s2.dp))
        }
        Column(GlanceModifier.defaultWeight()) {
            Row(GlanceModifier.fillMaxWidth()) {
                Text(l.titulo, GlanceModifier.defaultWeight(), TextStyle(color = c.texto, fontSize = 14.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                Spacer(GlanceModifier.width(EstagramSpacing.s2.dp))
                Text(l.quando, style = TextStyle(color = c.secundario, fontSize = 12.sp), maxLines = 1)
            }
            if (l.texto != null) Text(l.texto, style = TextStyle(color = c.texto, fontSize = 14.sp), maxLines = if (compacta) 1 else 2)
        }
    }
}

/** Botão "Atualizar": só pede; quem busca é o WorkManager. */
class AcaoAtualizarWidget : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        (context.applicationContext as? EstagramApp)?.widgets?.pedirManual()
    }
}

class ReceptorWidget : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = PainelWidget()

    private fun widgets(contexto: Context) = (contexto.applicationContext as? EstagramApp)?.widgets

    /** Widget criado, aparelho religado ou app atualizado: garante a atualização periódica. */
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        widgets(context)?.naTela()
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        super.onDeleted(context, appWidgetIds)
        widgets(context)?.removidos(appWidgetIds.toList())
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        widgets(context)?.semWidgets()
    }
}
