package br.com.jrlemedev.estagram.ui

import android.provider.Settings
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.LogicaEnquete
import br.com.jrlemedev.estagram.rede.EnqueteApp
import java.time.Instant
import kotlin.math.roundToInt

/** Vale true quando o sistema desligou as animações (Configurações > Acessibilidade): aí tudo vai direto ao valor final. */
@Composable
private fun semAnimacoes(): Boolean {
    val ctx = LocalContext.current
    return remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/**
 * Enquete dentro do post. Toque numa opção para votar; as barras crescem até o percentual (e o número sobe junto)
 * depois do voto, ao encerrar ou para o autor. O voto pode ser trocado enquanto a enquete está aberta.
 */
@Composable
fun CartaoEnquete(enquete: EnqueteApp, ehAutor: Boolean, agora: Instant, aoVotar: (opcaoId: String, aoFim: () -> Unit) -> Unit) {
    val c = LocalCores.current
    var escolhendo by remember { mutableStateOf<String?>(null) }
    val aberta = LogicaEnquete.aberta(enquete, agora)
    val mostrar = enquete.resultadoVisivel
    val votos = enquete.opcoes.map { it.votos ?: 0 }
    val pct = if (mostrar) LogicaEnquete.percentuais(votos) else votos.map { 0 }
    val maior = votos.maxOrNull() ?: 0
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    Column(
        Modifier.fillMaxWidth().background(c.bgRaised, forma).border(BorderStroke(1.dp, c.borderSubtle), forma).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        enquete.opcoes.forEachIndexed { i, o ->
            val minha = enquete.meuVoto == o.id
            OpcaoDaEnquete(
                texto = o.texto, percentual = pct[i], mostrar = mostrar, minha = minha, lider = mostrar && maior > 0 && votos[i] == maior,
                votos = votos[i], pendente = escolhendo == o.id,
                habilitada = aberta && escolhendo == null && !minha,
            ) {
                escolhendo = o.id
                aoVotar(o.id) { escolhendo = null }
            }
        }
        val total = LogicaEnquete.rotuloVotos(enquete.total) + if (mostrar || ehAutor) "" else " até agora"
        Text(
            "$total · ${LogicaEnquete.restante(enquete.encerraEm, agora)}",
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
        )
        val dica = when {
            !aberta -> null
            enquete.meuVoto != null -> "Você pode mudar seu voto até a enquete encerrar."
            !mostrar -> "Vote para ver o resultado."
            else -> null
        }
        dica?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary) }
    }
}

@Composable
private fun OpcaoDaEnquete(
    texto: String, percentual: Int, mostrar: Boolean, minha: Boolean, lider: Boolean, votos: Int,
    pendente: Boolean, habilitada: Boolean, aoToque: () -> Unit,
) {
    val c = LocalCores.current
    val sem = semAnimacoes()
    val forma = RoundedCornerShape(50)
    // A barra nasce em 0 e vai até o percentual: o alvo só muda depois da primeira composição, para a animação acontecer.
    var alvo by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(mostrar, percentual) { alvo = if (mostrar) percentual / 100f else 0f }
    val fracao by animateFloatAsState(alvo, if (sem) snap() else tween(900, easing = FastOutSlowInEasing), label = "barra")
    // Marca de "meu voto" entra com um pequeno salto.
    var marcaAlvo by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(minha) { marcaAlvo = if (minha) 1f else 0f }
    val marca by animateFloatAsState(marcaAlvo, if (sem) snap() else spring(dampingRatio = 0.45f, stiffness = 500f), label = "marca")
    val descricao = if (mostrar) "$texto: $percentual% (${LogicaEnquete.rotuloVotos(votos)})" + if (minha) ", seu voto" else "" else texto
    Box(
        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).clip(forma)
            .background(c.bgSurface, forma)
            .border(BorderStroke(if (minha) 2.dp else 1.dp, if (minha || pendente) c.actionPrimary else c.borderControl), forma)
            .clickable(enabled = habilitada, role = Role.Button, onClickLabel = "Votar em $texto") { aoToque() }
            .semantics(mergeDescendants = true) { contentDescription = descricao; selected = minha },
        contentAlignment = Alignment.CenterStart,
    ) {
        if (mostrar) {
            Box(
                Modifier.fillMaxHeight().fillMaxWidth(fracao.coerceIn(0f, 1f)).background(
                    Brush.horizontalGradient(c.bordaDegrade.map { it.copy(alpha = if (lider) 0.45f else 0.22f) }),
                ),
            )
        }
        Row(Modifier.padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
                if (minha) Icon(Icones.Check, null, tint = c.actionPrimary, modifier = Modifier.size(20.dp).scale(marca.coerceAtLeast(0f)))
            }
            Spacer(Modifier.width(EstagramSpacing.s2.dp))
            Text(
                texto, modifier = Modifier.weight(1f), color = c.textPrimary, style = MaterialTheme.typography.bodyMedium,
                fontWeight = if (lider || minha) FontWeight.Bold else FontWeight.Medium,
            )
            if (mostrar) {
                // O número acompanha a barra enquanto ela cresce.
                Text("${(fracao * 100f).roundToInt().coerceIn(0, 100)}%", color = c.textPrimary, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}
