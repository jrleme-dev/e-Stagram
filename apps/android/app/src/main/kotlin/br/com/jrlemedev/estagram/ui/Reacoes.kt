package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.Reacao
import br.com.jrlemedev.estagram.rede.ResumoReacoes

/**
 * Botão de reação de um post ou comentário: toque reage com ❤️ (ou tira a minha reação); toque longo
 * (ou a ação "Escolher reação" do leitor de tela) abre as 6 reações. Ao lado, as reações mais usadas.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BotaoReacao(resumo: ResumoReacoes, aoAlternar: () -> Unit, aoEscolher: (Reacao) -> Unit) {
    val c = LocalCores.current
    var aberto by remember { mutableStateOf(false) }
    val minha = Reacao.de(resumo.minha)
    val descricao = buildString {
        append(if (minha != null) "Sua reação: ${minha.rotulo}. " else "Sem reação sua. ")
        append("${resumo.total} reações")
        if (resumo.contagens.isNotEmpty()) append(": " + resumo.contagens.joinToString(", ") { "${it.qtd} ${Reacao.de(it.codigo)?.rotulo ?: "reação"}" })
    }
    Box {
        Row(
            Modifier.heightIn(min = EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.sm.dp))
                .combinedClickable(
                    role = Role.Button,
                    onClickLabel = if (minha != null) "Tirar minha reação" else "Curtir",
                    onClick = aoAlternar,
                    onLongClickLabel = "Escolher reação",
                    onLongClick = { aberto = true },
                )
                .padding(horizontal = EstagramSpacing.s2.dp)
                .semantics(mergeDescendants = true) {
                    contentDescription = descricao
                    customActions = listOf(CustomAccessibilityAction("Escolher reação") { aberto = true; true })
                },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (minha != null) {
                Text(minha.emoji, style = MaterialTheme.typography.titleMedium)
            } else {
                Icon(Icones.Coracao, null, tint = c.textSecondary, modifier = Modifier.size(22.dp))
            }
            Spacer(Modifier.width(EstagramSpacing.s2.dp))
            Text("${resumo.total}", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
            if (resumo.contagens.isNotEmpty()) {
                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                // Até 3 reações mais usadas, só como resumo visual (o texto de acessibilidade está na descrição).
                Text(
                    resumo.contagens.take(3).joinToString(" ") { "${Reacao.de(it.codigo)?.emoji.orEmpty()}${it.qtd}" },
                    color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }) {
            Row(Modifier.padding(horizontal = EstagramSpacing.s2.dp), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
                Reacao.entries.forEach { r ->
                    Box(
                        Modifier.size(EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.sm.dp))
                            .combinedClickable(role = Role.Button, onClickLabel = r.rotulo, onClick = { aberto = false; aoEscolher(r) })
                            .semantics { contentDescription = r.rotulo },
                        contentAlignment = Alignment.Center,
                    ) { Text(r.emoji, style = MaterialTheme.typography.titleLarge) }
                }
            }
        }
    }
}
