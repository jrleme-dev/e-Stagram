package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.ImagemFeed

fun iniciais(nome: String): String {
    val partes = nome.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val a = partes.firstOrNull()?.first()?.toString() ?: "?"
    val b = if (partes.size > 1) partes.last().first().toString() else ""
    return (a + b).uppercase()
}

/** Avatar: iniciais sobre o degradê da marca e, com `perfilId`, a foto de perfil por cima assim que carregar. Decorativo. */
@Composable
fun AvatarIniciais(nome: String, tamanho: Dp = 40.dp, perfilId: String? = null) {
    val c = LocalCores.current
    Box {
        Box(
            Modifier.size(tamanho).clip(CircleShape).background(Brush.linearGradient(c.marca)).clearAndSetSemantics { },
            contentAlignment = Alignment.Center,
        ) {
            Text(iniciais(nome), color = c.actionOnPrimary, fontWeight = FontWeight.Bold, fontSize = (tamanho.value * 0.38f).sp)
            val imagens = LocalImagens.current
            if (perfilId != null && imagens != null) {
                val foto by androidx.compose.runtime.produceState<ImageBitmap?>(null, perfilId, imagens) { value = imagens.avatar(perfilId) }
                foto?.let { Image(it, null, Modifier.size(tamanho).clip(CircleShape), contentScale = ContentScale.Crop) }
            }
        }
        // Com o id do perfil (e dentro da área de membros), mostra a bolinha de online/offline.
        if (perfilId != null) BoxScopeBolinha(perfilId, Modifier.align(Alignment.BottomEnd))
    }
}

/**
 * Grade de imagens do post (mesma regra da web): 1 inteira, na proporção dela; 2 lado a lado; 3 com a primeira alta; 4 em 2x2.
 * Nenhuma imagem é cortada: cada uma aparece inteira na sua célula (com fundo neutro nas sobras).
 * Sem a imagem carregada (ou sem rede), mostra um bloco neutro do degradê da marca.
 */
@Composable
fun GradeImagens(imagens: List<ImagemFeed>, bitmaps: List<ImageBitmap?>, aoAbrirImagem: ((Int) -> Unit)? = null, aoDuploToque: (() -> Unit)? = null) {
    val n = imagens.size.coerceAtMost(4)
    if (n == 0) return
    val c = LocalCores.current
    val folga = 4.dp
    @Composable
    fun Bloco(i: Int, modifier: Modifier) {
        val rotulo = imagens[i].alt ?: "Imagem ${i + 1} de $n da publicação"
        val bmp = bitmaps.getOrNull(i)
        if (bmp != null) {
            val toque = if (aoAbrirImagem != null) {
                Modifier.combinedClickable(
                    role = Role.Button, onClickLabel = "Ampliar a imagem",
                    onDoubleClick = aoDuploToque, onClick = { aoAbrirImagem(i) },
                )
            } else Modifier
            Image(bmp, rotulo, modifier.background(c.bgRaised).then(toque), contentScale = ContentScale.Fit)
        } else {
            Box(modifier.background(Brush.linearGradient(c.marca)).alpha(0.35f).semantics { contentDescription = rotulo })
        }
    }
    // Uma imagem só: o quadro segue a proporção real dela (entre 0,5 e 2,4, para não ficar gigante nem uma faixa fina).
    val unica = imagens.firstOrNull()?.takeIf { n == 1 && it.largura > 0 && it.altura > 0 }
    val proporcao = unica?.let { (it.largura.toFloat() / it.altura).coerceIn(0.5f, 2.4f) } ?: 1.6f
    Box(Modifier.fillMaxWidth().aspectRatio(proporcao).clip(RoundedCornerShape(EstagramRadius.md.dp))) {
        when (n) {
            1 -> Bloco(0, Modifier.fillMaxSize())
            2 -> Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(folga)) {
                Bloco(0, Modifier.weight(1f).fillMaxSize()); Bloco(1, Modifier.weight(1f).fillMaxSize())
            }
            3 -> Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(folga)) {
                Bloco(0, Modifier.weight(1f).fillMaxSize())
                Column(Modifier.weight(1f).fillMaxSize(), verticalArrangement = Arrangement.spacedBy(folga)) {
                    Bloco(1, Modifier.weight(1f).fillMaxWidth()); Bloco(2, Modifier.weight(1f).fillMaxWidth())
                }
            }
            else -> Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(folga)) {
                Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(folga)) {
                    Bloco(0, Modifier.weight(1f).fillMaxSize()); Bloco(1, Modifier.weight(1f).fillMaxSize())
                }
                Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(folga)) {
                    Bloco(2, Modifier.weight(1f).fillMaxSize()); Bloco(3, Modifier.weight(1f).fillMaxSize())
                }
            }
        }
    }
}

/** Caixa "O que você quer compartilhar?" no topo do feed. Abre a tela de publicar. */
@Composable
fun CaixaCompartilhar(nome: String, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AvatarIniciais(nome, 40.dp)
        Spacer(Modifier.width(EstagramSpacing.s3.dp))
        Row(
            Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp)
                .border(1.5.dp, Brush.linearGradient(c.bordaDegrade), RoundedCornerShape(EstagramRadius.sm.dp))
                .clip(RoundedCornerShape(EstagramRadius.sm.dp))
                .clickable(role = Role.Button, onClickLabel = "Escrever uma publicação", onClick = aoAbrir)
                .padding(horizontal = EstagramSpacing.s3.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("O que você quer compartilhar?", color = c.textMuted, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            Icon(Icones.Imagem, null, tint = c.textSecondary, modifier = Modifier.size(22.dp))
        }
    }
}

enum class Destino(val rotulo: String, val icone: ImageVector) {
    INICIO("Início", Icones.Inicio),
    PESSOAS("Pessoas", Icones.Pessoas),
    PUBLICAR("Publicar", Icones.Mais),
    NOTIFICACOES("Notificações", Icones.Sino),
    PERFIL("Perfil", Icones.Pessoa),
}

/** Barra inferior com os cinco destinos (docs/design/UI-UX-v1.0.md): Publicar é o botão de ação em destaque. */
@Composable
fun BarraInferior(atual: Destino, naoLidas: Int = 0, aoEscolher: (Destino) -> Unit) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth().background(c.bgSurface)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.borderSubtle))
        Row(Modifier.fillMaxWidth().navigationBarsPadding().height(64.dp), verticalAlignment = Alignment.CenterVertically) {
            Destino.entries.forEach { d ->
                val ativo = d == atual
                Column(
                    Modifier.weight(1f).fillMaxSize()
                        .selectable(selected = ativo, role = Role.Tab, onClick = { aoEscolher(d) })
                        .then(
                            if (d == Destino.NOTIFICACOES && naoLidas > 0) {
                                Modifier.semantics { contentDescription = "${d.rotulo}, $naoLidas ${if (naoLidas == 1) "não lida" else "não lidas"}" }
                            } else Modifier,
                        ),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    if (d == Destino.PUBLICAR) {
                        Box(
                            Modifier.size(44.dp).background(c.actionPrimary, RoundedCornerShape(EstagramRadius.md.dp))
                                .semantics { contentDescription = d.rotulo },
                            contentAlignment = Alignment.Center,
                        ) { Icon(d.icone, null, tint = c.actionOnPrimary, modifier = Modifier.size(24.dp)) }
                    } else {
                        val cor = if (ativo) c.actionLink else c.textSecondary
                        Box {
                            Icon(d.icone, null, tint = cor, modifier = Modifier.size(24.dp))
                            if (d == Destino.NOTIFICACOES && naoLidas > 0) {
                                Box(
                                    Modifier.align(Alignment.TopEnd).size(10.dp).background(c.actionPrimary, androidx.compose.foundation.shape.CircleShape),
                                )
                            }
                        }
                        Text(d.rotulo, color = cor, fontSize = 11.sp, fontWeight = if (ativo) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                    }
                }
            }
        }
    }
}

/** Botão que mostra um indicador de carregamento (e um texto de andamento) enquanto a ação roda; fica desabilitado nesse tempo. */
@Composable
fun BotaoCarregando(texto: String, textoOcupado: String, carregando: Boolean, modifier: Modifier = Modifier, enabled: Boolean = true, aoClicar: () -> Unit) {
    androidx.compose.material3.Button(onClick = aoClicar, enabled = enabled && !carregando, modifier = modifier) {
        if (carregando) {
            androidx.compose.material3.CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = LocalCores.current.actionOnPrimary)
            Spacer(Modifier.width(EstagramSpacing.s2.dp))
            Text(textoOcupado)
        } else Text(texto)
    }
}
