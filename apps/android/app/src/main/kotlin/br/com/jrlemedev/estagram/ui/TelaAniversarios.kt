package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.aniversarios.Aniversariante
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.aniversarios.MesAno
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import kotlinx.coroutines.CancellationException
import java.time.LocalDate
import java.time.ZoneId

/**
 * Menu "Aniversariantes do mês" (ticket 69): o mês agrupado por dia, com avatar, nome e dia; setas para o mês anterior e seguinte e
 * atalho para o cartão de quem faz aniversário hoje. O banco só devolve quem é a própria pessoa ou seguidor mútuo (a data é privada).
 */
@Composable
fun TelaAniversarios(aoVoltar: () -> Unit, aoAbrirPerfil: (String) -> Unit, aoAbrirCartao: (String) -> Unit) {
    val fonte = LocalAniversarios.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    val hoje = remember { LocalDate.now(ZoneId.of("America/Sao_Paulo")) }
    var ano by rememberSaveable { mutableIntStateOf(hoje.year) }
    var mes by rememberSaveable { mutableIntStateOf(hoje.monthValue) }
    var tentativa by remember { mutableIntStateOf(0) }
    var lista by remember { mutableStateOf<List<Aniversariante>?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    BackHandler(onBack = aoVoltar)
    LaunchedEffect(ano, mes, tentativa) {
        lista = null; erro = null
        try { lista = fonte.aniversariantesDoMes(ano, mes) }
        catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDeAniversario(e) }
    }
    val atual = MesAno(ano, mes)
    val anterior = LogicaAniversarios.mesVizinho(atual, -1)
    val seguinte = LogicaAniversarios.mesVizinho(atual, 1)

    Column(Modifier.fillMaxSize().background(c.bgCanvas).padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text("Aniversariantes do mês", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            OutlinedButton(
                onClick = { anterior?.let { ano = it.ano; mes = it.mes } }, enabled = anterior != null,
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Mês anterior" },
            ) { Text("‹") }
            Text(
                LogicaAniversarios.tituloMes(atual).replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
                modifier = Modifier.weight(1f).semantics { heading() }, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
            OutlinedButton(
                onClick = { seguinte?.let { ano = it.ano; mes = it.mes } }, enabled = seguinte != null,
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Mês seguinte" },
            ) { Text("›") }
        }
        val itens = lista
        when {
            erro != null -> Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text(erro!!, color = c.statusError)
                OutlinedButton(onClick = { tentativa++ }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Tentar de novo") }
            }
            itens == null -> CircularProgressIndicator()
            itens.isEmpty() -> Text(
                "Ninguém aniversaria neste mês entre quem você segue mutuamente. Para aparecer aqui, a pessoa informa a data e vocês se seguem.",
                color = c.textSecondary,
            )
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                LogicaAniversarios.porDia(itens).forEach { (dia, pessoas) ->
                    item(key = "d$dia") {
                        Text(
                            "Dia $dia${if (pessoas.any { it.hoje }) " · hoje" else ""}", style = MaterialTheme.typography.titleSmall, color = c.textPrimary,
                            modifier = Modifier.semantics { heading() },
                        )
                    }
                    items(pessoas, key = { it.perfilId }) { p -> LinhaAniversariante(p, aoAbrirPerfil, aoAbrirCartao) }
                }
            }
        }
    }
}

@Composable
private fun LinhaAniversariante(p: Aniversariante, aoAbrirPerfil: (String) -> Unit, aoAbrirCartao: (String) -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    Row(
        Modifier.fillMaxWidth().background(if (p.hoje) c.selection else c.bgSurface, forma).border(1.dp, c.borderSubtle, forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir o perfil de @${p.usuario}") { aoAbrirPerfil(p.usuario) }
            .padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        AvatarIniciais(p.nome, 40.dp, p.perfilId)
        Column(Modifier.weight(1f)) {
            Text(p.nome + if (p.eu) " (você)" else "", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
            Text("@${p.usuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
        if (p.hoje && p.postId != null) TextButton(onClick = { aoAbrirCartao(p.postId) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ver cartão") }
    }
}
