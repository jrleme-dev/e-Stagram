package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.eventos.FaixaEventos
import br.com.jrlemedev.estagram.eventos.LogicaEventos
import br.com.jrlemedev.estagram.eventos.Proximidade
import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import java.time.Instant

/**
 * "Próximos eventos" no topo do feed (ticket 70): parada, sem capa e sem avanço automático. Um evento ocupa a largura toda;
 * com vários, desliza-se com o dedo. [aoLembrete] recebe o lembrete já salvo pelo banco, para o post do mesmo evento acompanhar.
 */
@Composable
fun FaixaProximosEventos(
    eventos: List<ResumoEventoApp>, agora: Instant, aoVerTodos: () -> Unit, aoAbrir: (String) -> Unit, aoLembrete: (String, Boolean, Boolean) -> Unit,
) {
    if (eventos.isEmpty()) return
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.lg.dp)
    var lembrando by remember { mutableStateOf<ResumoEventoApp?>(null) }
    Column(Modifier.fillMaxWidth().background(c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).padding(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Icon(Icones.Calendario, null, tint = c.actionLink, modifier = Modifier.size(20.dp))
            Text("Próximos eventos", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.weight(1f).semantics { heading() })
            TextButton(onClick = aoVerTodos, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Ver todos os eventos" }) {
                Text("Ver todos", color = c.actionLink)
            }
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val largura = if (eventos.size == 1) maxWidth else minOf(315.dp, maxWidth * 0.88f)
            // No máximo 5 cartões: uma linha simples deixa todos com a mesma altura, em qualquer tamanho de letra.
            Row(
                Modifier.clip(RoundedCornerShape(EstagramRadius.md.dp)).horizontalScroll(rememberScrollState()).height(IntrinsicSize.Max),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                eventos.forEach { e -> CartaoFaixa(e, agora, largura, aoAbrir = { aoAbrir(e.id) }, aoLembrar = { lembrando = e }) }
            }
        }
    }
    lembrando?.let { e ->
        DialogoLembrete(
            eventoId = e.id, diaInteiro = e.diaInteiro, instanteVespera = e.instanteVespera, instanteNoDia = e.instanteNoDia, atual = e.lembrete,
            aoFechar = { lembrando = null }, aoSalvo = { r -> aoLembrete(e.id, r.vespera, r.noDia) },
        )
    }
}

@Composable
private fun CartaoFaixa(e: ResumoEventoApp, agora: Instant, largura: Dp, aoAbrir: () -> Unit, aoLembrar: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    val horario = FaixaEventos.horarioCurto(e.inicio, e.fim, e.diaInteiro)
    Column(
        Modifier.width(largura).fillMaxHeight().clip(forma).background(c.bgRaised).border(1.dp, c.borderControl, forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir o evento", onClick = aoAbrir).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            BlocoData(e.inicio)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
                SeloProximidade(FaixaEventos.proximidade(e.inicio, agora))
                Text(e.titulo, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = c.textPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        // O quadro da data é decorativo; quem usa leitor de tela ouve a data completa junto do horário.
        LinhaFaixa(Icones.Relogio, horario, 2, "${LogicaEventos.diaDaSemana(e.inicio)}, ${LogicaEventos.dataCurta(e.inicio)}, $horario")
        LinhaFaixa(Icones.Local, e.local, 1, "Local: ${e.local}")
        if (FaixaEventos.podeLembrar(e.lembrete, e.instanteVespera, e.instanteNoDia, agora)) {
            val ativo = e.lembrete.ativo
            Spacer(Modifier.weight(1f))
            OutlinedButton(
                onClick = aoLembrar,
                modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                    .semantics { contentDescription = if (ativo) "Lembrete ativo para ${e.titulo}. Alterar" else "Lembrar-me de ${e.titulo}" },
            ) {
                Icon(Icones.Sino, null, tint = c.actionLink, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (ativo) "Lembrete ativo" else "Lembrar-me", color = c.actionLink)
            }
        }
    }
}

@Composable
private fun SeloProximidade(p: Proximidade) {
    val c = LocalCores.current
    val cor = when (p.tipo) {
        Proximidade.Tipo.AGORA -> c.statusSuccess
        Proximidade.Tipo.AMANHA -> c.accentInfo
        else -> c.actionLink
    }
    val fundo = if (p.tipo == Proximidade.Tipo.HOJE || p.tipo == Proximidade.Tipo.DIAS) c.selection else c.bgSurface
    Row(
        Modifier.background(fundo, RoundedCornerShape(12.dp)).padding(horizontal = 8.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        if (p.tipo == Proximidade.Tipo.AGORA) Box(Modifier.size(6.dp).background(cor, CircleShape))
        Text(p.rotulo, color = cor, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun LinhaFaixa(icone: androidx.compose.ui.graphics.vector.ImageVector, texto: String, linhas: Int, descricao: String) {
    val c = LocalCores.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Icon(icone, null, tint = c.textSecondary, modifier = Modifier.size(16.dp))
        Text(
            texto, color = c.textSecondary, style = MaterialTheme.typography.bodySmall, maxLines = linhas, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).semantics { contentDescription = descricao },
        )
    }
}
