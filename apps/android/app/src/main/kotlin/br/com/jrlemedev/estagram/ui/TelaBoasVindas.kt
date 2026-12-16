package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.boasvindas.PASSOS_BOAS_VINDAS
import br.com.jrlemedev.estagram.boasvindas.proximoPasso
import br.com.jrlemedev.estagram.design.EstagramSpacing
import kotlinx.coroutines.launch

/** Carrossel de boas-vindas. [aoConcluir] vale tanto para "Pular" quanto para "Começar". */
@Composable
fun TelaBoasVindas(aoConcluir: () -> Unit) {
    val c = LocalCores.current
    val total = PASSOS_BOAS_VINDAS.size
    val pager = rememberPagerState(pageCount = { total })
    val escopo = rememberCoroutineScope()
    val ultimo = pager.currentPage == total - 1

    Column(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding().padding(EstagramSpacing.s6.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            // Some no último passo para não haver dois botões com o mesmo efeito.
            if (!ultimo) TextButton(onClick = aoConcluir) { Text("Pular") } else Spacer(Modifier.height(48.dp))
        }
        HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth()) { i ->
            val p = PASSOS_BOAS_VINDAS[i]
            Column(
                Modifier.fillMaxSize().padding(horizontal = EstagramSpacing.s2.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                // Número decorativo: o leitor de tela já recebe "Passo x de y" abaixo.
                Box(
                    Modifier.size(96.dp).clip(CircleShape).background(c.actionPrimary).clearAndSetSemantics { },
                    contentAlignment = Alignment.Center,
                ) { Text("${i + 1}", style = MaterialTheme.typography.displaySmall, color = c.actionOnPrimary) }
                Spacer(Modifier.height(EstagramSpacing.s6.dp))
                Text(
                    p.titulo, style = MaterialTheme.typography.headlineMedium, color = c.textPrimary, textAlign = TextAlign.Center,
                    modifier = Modifier.semantics { contentDescription = "Passo ${i + 1} de $total. ${p.titulo}" },
                )
                Spacer(Modifier.height(EstagramSpacing.s4.dp))
                Text(p.texto, style = MaterialTheme.typography.bodyLarge, color = c.textSecondary, textAlign = TextAlign.Center)
            }
        }
        Row(Modifier.fillMaxWidth().padding(vertical = EstagramSpacing.s4.dp), horizontalArrangement = Arrangement.Center) {
            repeat(total) { i ->
                Box(
                    Modifier.padding(horizontal = 4.dp).size(if (i == pager.currentPage) 12.dp else 8.dp).clip(CircleShape)
                        .background(if (i == pager.currentPage) c.actionPrimary else c.borderControl).clearAndSetSemantics { },
                )
            }
        }
        Button(
            onClick = { proximoPasso(pager.currentPage)?.let { escopo.launch { pager.animateScrollToPage(it) } } ?: aoConcluir() },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (ultimo) "Começar" else "Próximo") }
    }
}
