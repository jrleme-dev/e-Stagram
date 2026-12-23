package br.com.jrlemedev.estagram.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.BuildConfig
import br.com.jrlemedev.estagram.agenda.LogicaAgenda
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.AvisoAgendaNoFeed

/**
 * Aviso da Agenda no feed Geral (ticket 52): post simples do sistema, sem autor nem menu. O botão abre a edição no site
 * (a Agenda ainda não tem tela no app); o endereço só é montado com um id UUID válido. Texto sempre puro.
 */
@Composable
fun CorpoAvisoAgendaFeed(aviso: AvisoAgendaNoFeed) {
    val c = LocalCores.current
    val contexto = LocalContext.current
    val url = LogicaAgenda.urlDaEdicao(BuildConfig.SITE_URL, aviso.id)
    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(Modifier.padding(end = reservaMotivo()), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).background(c.bgRaised, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                Icon(Icones.Calendario, null, tint = c.actionLink, modifier = Modifier.size(22.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(LogicaAgenda.titulo(aviso.tipo), style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                Text(LogicaAgenda.texto(aviso.tipo, aviso.data, aviso.titulo), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
            }
        }
        if (url != null) {
            Button(onClick = { abrirNoNavegador(contexto, url) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Abrir a Agenda") }
        }
    }
}

private fun abrirNoNavegador(contexto: android.content.Context, url: String) {
    try { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: ActivityNotFoundException) { }
}
