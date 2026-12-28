package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.design.EstagramTemasPost

/**
 * Escolha opcional do tema do post (ticket 68). "Nenhum" é o padrão; os temas vêm do catálogo gerado.
 * O teto de aplicações por 24 h é do banco: aqui só se avisa.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SeletorTemaPost(atual: String?, habilitado: Boolean, aoEscolher: (String?) -> Unit, modifier: Modifier = Modifier) {
    val c = LocalCores.current
    val escuro = LocalEscuro.current
    Column(modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Text("Tema (opcional)", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        Text(
            "Dá cor e uma animação ao post. No máximo ${EstagramTemasPost.APLICACOES} posts com tema a cada ${EstagramTemasPost.HORAS} horas.",
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            FilterChip(
                selected = atual == null, onClick = { aoEscolher(null) }, enabled = habilitado, label = { Text("Nenhum") },
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
            )
            EstagramTemasPost.todos.forEach { t ->
                val cor = t.cor(escuro)
                FilterChip(
                    selected = atual == t.id, onClick = { aoEscolher(t.id) }, enabled = habilitado,
                    label = { Text(t.nome, color = cor) },
                    leadingIcon = { IconeSeloTema(t, cor, 16.dp) },
                    colors = FilterChipDefaults.filterChipColors(),
                    modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                )
            }
        }
    }
}
