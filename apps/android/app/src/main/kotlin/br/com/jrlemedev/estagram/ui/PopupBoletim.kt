package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.boletim.Boletim
import br.com.jrlemedev.estagram.boletim.FonteBoletim
import br.com.jrlemedev.estagram.boletim.LogicaBoletim
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * Boletim de novidades (ticket 53): aparece uma vez por pessoa depois de cada deploy, com saudação pelo primeiro nome e só os itens
 * do papel dela (o filtro é do banco). Fechar de qualquer jeito (Entendi, voltar, fora do cartão) conta como lido.
 * Falha de rede ao buscar ou ao marcar nunca atrapalha o app: o boletim só volta a aparecer no próximo acesso.
 */
@Composable
fun PopupBoletim(fonte: FonteBoletim, perfilId: String, aniversarios: br.com.jrlemedev.estagram.aniversarios.FonteAniversarios? = null) {
    var boletim by remember(perfilId) { mutableStateOf<Boletim?>(null) }
    val escopo = rememberCoroutineScope()
    LaunchedEffect(perfilId) {
        boletim = try { LogicaBoletim.ler(fonte.boletimPendente()) } catch (e: CancellationException) { throw e } catch (_: Exception) { null }
    }
    val b = boletim ?: return
    val c = LocalCores.current
    // Ticket 69: o boletim que apresenta os aniversários pede a data (uma vez; quem já informou não é perguntado). Fechar conta como lido.
    val pede by produceState(false, b.id, aniversarios) {
        value = aniversarios != null && LogicaAniversarios.deveAperguntar(
            b.itens.map { it.titulo },
            try { aniversarios.aniversarioDoPerfil(perfilId) != null } catch (e: CancellationException) { throw e } catch (_: Exception) { true },
        )
    }
    fun fechar() {
        boletim = null
        escopo.launch { try { fonte.marcarBoletimLido(b.id) } catch (e: CancellationException) { throw e } catch (_: Exception) { } }
    }
    AlertDialog(
        onDismissRequest = ::fechar,
        containerColor = c.bgSurface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Novidades · ${b.versao}", color = c.textSecondary, style = MaterialTheme.typography.labelMedium)
                Text(b.titulo, color = c.textPrimary, style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            }
        },
        text = {
            Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                Text("Olá, ${LogicaBoletim.primeiroNome(b.nome)}!", color = c.textPrimary, fontWeight = FontWeight.SemiBold)
                b.resumo?.let { Text(it, color = c.textSecondary, style = MaterialTheme.typography.bodyMedium) }
                b.itens.forEach { i ->
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(i.titulo, color = c.textPrimary, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                        Text(i.texto, color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
                    }
                }
                if (pede) {
                    Text("Preencha sua data de aniversário", color = c.textPrimary, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall, modifier = Modifier.semantics { heading() })
                    CampoAniversario(aniversarios, perfilId)
                    Text("Se preferir, toque em Agora não: não perguntaremos de novo e você pode informar depois em Preferências.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = ::fechar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).padding(end = 4.dp)) { Text(if (pede) "Agora não" else "Entendi") }
        },
    )
}
