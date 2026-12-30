package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import br.com.jrlemedev.estagram.EstagramApp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.widget.ConfigWidget
import br.com.jrlemedev.estagram.widget.ConfigurarWidgetActivity
import br.com.jrlemedev.estagram.widget.WidgetsNaTela

/** Escolhas de um widget: aba, "Ocultar conteúdo" e o aviso de que a tela inicial fica à vista. */
@Composable
fun TelaConfigurarWidget(logado: Boolean, atual: ConfigWidget?, aoSalvar: (AbaFeed, Boolean) -> Unit, aoEntrar: () -> Unit, aoCancelar: () -> Unit) {
    val c = LocalCores.current
    var aba by rememberSaveable { mutableStateOf(atual?.aba ?: AbaFeed.GERAL) }
    var ocultar by rememberSaveable { mutableStateOf(atual?.ocultar ?: false) }
    Column(
        Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s4.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        Text("Widget do e-Stagram", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        if (!logado) {
            Text("Entre no e-Stagram primeiro. Depois, adicione o widget de novo.", color = c.textSecondary)
            Button(aoEntrar, Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) { Text("Abrir o e-Stagram") }
            TextButton(aoCancelar, Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") }
            return@Column
        }
        Text("Quais posts mostrar", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        Column(Modifier.fillMaxWidth().selectableGroup()) {
            listOf(AbaFeed.GERAL to "Posts de todos os membros", AbaFeed.SEGUINDO to "Só de quem você segue").forEach { (opcao, explicacao) ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).selectable(selected = aba == opcao, role = Role.RadioButton, onClick = { aba = opcao }),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = aba == opcao, onClick = null)
                    Spacer(Modifier.width(EstagramSpacing.s2.dp))
                    Column {
                        Text(opcao.rotulo, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
                        Text(explicacao, color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).toggleable(value = ocultar, role = Role.Switch, onValueChange = { ocultar = it }),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Ocultar conteúdo", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
                Text("Mostra só quem publicou e quando.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
            }
            Switch(checked = ocultar, onCheckedChange = null)
        }
        Text(
            "Quem olhar sua tela inicial pode ver os posts.", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.fillMaxWidth().background(c.bgRaised, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        )
        Button({ aoSalvar(aba, ocultar) }, Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) {
            Text(if (atual == null) "Adicionar widget" else "Salvar")
        }
        TextButton(aoCancelar, Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") }
    }
}

/** Seção de Preferências: adicionar um widget e mudar os que já estão na tela inicial. */
@Composable
fun ConfigWidgets() {
    val contexto = LocalContext.current
    val app = contexto.applicationContext as? EstagramApp ?: return
    val c = LocalCores.current
    var atuais by remember { mutableStateOf(app.widgets.daConta()) }
    var explicar by rememberSaveable { mutableStateOf(!WidgetsNaTela.podePedir(contexto)) }
    // A pessoa volta da tela inicial ou da configuração: relê o que existe.
    LifecycleResumeEffect(Unit) { atuais = app.widgets.daConta(); onPauseOrDispose { } }

    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Text("Veja os posts recentes sem abrir o app. Você escolhe o que aparece e pode ocultar o conteúdo.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
        atuais.forEachIndexed { i, (id, config) ->
            val nome = if (atuais.size == 1) "Widget" else "Widget ${i + 1}"
            Row(
                Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s1.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("$nome: ${config.aba.rotulo}${if (config.ocultar) ", conteúdo oculto" else ""}", Modifier.weight(1f), color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
                TextButton(
                    { contexto.startActivity(ConfigurarWidgetActivity.intent(contexto, id)) },
                    Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Mudar $nome" },
                ) { Text("Mudar") }
            }
        }
        if (explicar) {
            Text("Para adicionar, toque e segure um espaço vazio da tela inicial, escolha Widgets e procure por e-Stagram.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        } else OutlinedButton({ if (!WidgetsNaTela.pedir(contexto)) explicar = true }, Modifier.heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) { Text("Adicionar à tela inicial") }
    }
}
