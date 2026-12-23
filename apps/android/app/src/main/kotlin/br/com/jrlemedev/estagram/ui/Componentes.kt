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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.animation.core.animateFloat
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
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
import br.com.jrlemedev.estagram.festivos.EstadoBotao
import br.com.jrlemedev.estagram.festivos.TelaPrevia

fun iniciais(nome: String): String {
    val partes = nome.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val a = partes.firstOrNull()?.first()?.toString() ?: "?"
    val b = if (partes.size > 1) partes.last().first().toString() else ""
    return (a + b).uppercase()
}

/** Avatar: iniciais sobre fundo tonal (sem degradê, V2) e, com `perfilId`, a foto de perfil por cima assim que carregar. Decorativo. */
@Composable
fun AvatarIniciais(nome: String, tamanho: Dp = 44.dp, perfilId: String? = null) {
    val c = LocalCores.current
    Box {
        Box(
            Modifier.size(tamanho).clip(CircleShape).background(c.selection).clearAndSetSemantics { },
            contentAlignment = Alignment.Center,
        ) {
            Text(iniciais(nome), color = c.actionLink, fontWeight = FontWeight.Bold, fontSize = (tamanho.value * 0.34f).sp, letterSpacing = (-0.04).sp)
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
 * Sem a imagem carregada (ou sem rede), mostra um bloco neutro (superfície elevada).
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
            Box(modifier.background(c.bgRaised).semantics { contentDescription = rotulo })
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

/**
 * Composer compacto do topo do feed (v2.0): avatar 44, campo tonal com borda discreta e três atalhos (foto, galeria, enquete).
 * Tudo abre a tela de publicar; quem escolhe câmera, imagens ou enquete lá é a pessoa.
 */
@Composable
fun CaixaCompartilhar(nome: String, aoAbrir: () -> Unit) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(EstagramRadius.lg.dp)).background(c.bgSurface)
            .border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp)).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AvatarIniciais(nome, 44.dp)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Row(
                Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp)
                    .clip(RoundedCornerShape(EstagramRadius.lg.dp)).background(if (atributosVisuais().efeitos != null) c.selection else c.bgRaised)
                    .border(1.dp, if (atributosVisuais().efeitos != null) c.actionLink else c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp))
                    .fileteFestivo(inset = 12.dp, naBase = true)
                    .clickable(role = Role.Button, onClickLabel = "Escrever uma publicação", onClick = aoAbrir)
                    .padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) { Text("O que você quer compartilhar?", color = c.textMuted, style = MaterialTheme.typography.bodyMedium) }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            AtalhoComposer("Câmera", Icones.Camera, aoAbrir)
            AtalhoComposer("Galeria", Icones.Imagem, aoAbrir)
            AtalhoComposer("Enquete", Icones.Enquete, aoAbrir)
        }
    }
}

@Composable
private fun AtalhoComposer(texto: String, icone: ImageVector, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.heightIn(min = EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.md.dp))
            .clickable(role = Role.Button, onClickLabel = "Escrever uma publicação com $texto".lowercase(), onClick = aoClicar)
            .padding(horizontal = EstagramSpacing.s2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icone, null, tint = c.textSecondary, modifier = Modifier.size(20.dp))
        Text(texto, color = c.textSecondary, style = MaterialTheme.typography.labelLarge)
    }
}

/** Selo de contagem (teto visual 99+); a descrição acessível vem do item que o contém. */
@Composable
fun SeloContagem(n: Int, modifier: Modifier = Modifier) {
    if (n <= 0) return
    val c = LocalCores.current
    Box(
        modifier.heightIn(min = 16.dp).widthIn(min = 16.dp).clip(CircleShape).background(c.selection).border(1.dp, c.borderControl, CircleShape)
            .padding(horizontal = 4.dp).clearAndSetSemantics { },
        contentAlignment = Alignment.Center,
    ) { Text(if (n > 99) "99+" else n.toString(), color = c.actionLink, fontSize = 10.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
}

/**
 * Balança o ícone por ~0,7 s a cada 5 s enquanto `ativo` (ex.: Conversas com mensagem não lida), para chamar a atenção sem prender o olhar.
 * Parado quando "Remover animações" está ligado ou a escala de animações do sistema é zero.
 */
@Composable
fun Modifier.balancarParaChamar(ativo: Boolean): Modifier {
    if (!ativo || !movimentoPermitido()) return this
    val transicao = androidx.compose.animation.core.rememberInfiniteTransition(label = "chamar")
    val angulo = transicao.animateFloat(
        0f, 0f,
        androidx.compose.animation.core.infiniteRepeatable(
            androidx.compose.animation.core.keyframes {
                durationMillis = 5000
                0f at 0; -14f at 100; 12f at 250; -9f at 400; 6f at 550; 0f at 700; 0f at 5000
            },
        ),
        label = "angulo",
    ).value
    return this.graphicsLayer {
        transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0.15f)
        rotationZ = angulo
    }
}

/** Botão de ícone com área de toque de 48 dp (ícone de 24). */
@Composable
fun BotaoIcone(icone: ImageVector, descricao: String, modifier: Modifier = Modifier, selo: Int = 0, chamar: Boolean = false, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Box(
        modifier.size(EstagramBrand.targetDp.dp).clip(CircleShape)
            .clickable(role = Role.Button, onClickLabel = descricao, onClick = aoClicar)
            .semantics(mergeDescendants = true) { contentDescription = descricao },
        contentAlignment = Alignment.Center,
    ) {
        Box {
            Icon(icone, null, tint = c.textSecondary, modifier = Modifier.size(24.dp).balancarParaChamar(chamar))
            if (selo > 0) SeloContagem(selo, Modifier.align(Alignment.TopEnd).offset(x = 8.dp, y = (-6).dp))
        }
    }
}

enum class Destino(val rotulo: String, val rotuloAcessivel: String, val icone: ImageVector) {
    INICIO("Início", "Início", Icones.Inicio),
    PESSOAS("Pessoas", "Pessoas", Icones.Pessoas),
    PUBLICAR("Publicar", "Publicar", Icones.Mais),
    NOTIFICACOES("Avisos", "Notificações", Icones.Sino),
    PERFIL("Perfil", "Perfil", Icones.Pessoa),
}

/** Um destino da navegação: indicador em cápsula 52×32 (Publicar: botão 44×36), rótulo sempre visível, alvo ≥ 48 dp. */
@Composable
private fun ItemNavegacao(d: Destino, ativo: Boolean, naoLidas: Int, modifier: Modifier, enfeitePublicar: Boolean = false, aoEscolher: (Destino) -> Unit) {
    val c = LocalCores.current
    val destaque = if (atributosVisuais().efeitos != null) c.accentDestaque else c.actionLink
    val cor by androidx.compose.animation.animateColorAsState(if (ativo) destaque else c.textSecondary, androidx.compose.animation.core.tween(180), label = "cor-destino")
    val fundo by androidx.compose.animation.animateColorAsState(if (ativo) c.selection else androidx.compose.ui.graphics.Color.Transparent, androidx.compose.animation.core.tween(180), label = "indicador")
    val descricao = if (d == Destino.NOTIFICACOES && naoLidas > 0) "${d.rotuloAcessivel}, $naoLidas ${if (naoLidas == 1) "não lida" else "não lidas"}" else d.rotuloAcessivel
    Column(
        modifier.heightIn(min = 64.dp).clip(RoundedCornerShape(EstagramRadius.md.dp))
            .selectable(selected = ativo, role = Role.Tab, onClick = { aoEscolher(d) })
            .semantics(mergeDescendants = true) { contentDescription = descricao },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        if (d == Destino.PUBLICAR) {
            Box(Modifier.size(width = 44.dp, height = 36.dp).background(c.actionPrimary, RoundedCornerShape(13.dp)), contentAlignment = Alignment.Center) {
                Icon(d.icone, null, tint = c.actionOnPrimary, modifier = Modifier.size(24.dp))
                // Ação principal do feed: o enfeite da data fica no canto do botão (só na Página inicial e com o botão ativo).
                if (enfeitePublicar) EnfeiteBotao(EstadoBotao.ATIVO, TelaPrevia.FEED, Modifier.align(Alignment.TopStart))
            }
        } else {
            Box(Modifier.size(width = 52.dp, height = 32.dp).background(fundo, CircleShape), contentAlignment = Alignment.Center) {
                Box {
                    Icon(d.icone, null, tint = cor, modifier = Modifier.size(24.dp))
                    if (d == Destino.NOTIFICACOES) SeloContagem(naoLidas, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-6).dp))
                }
            }
        }
        Spacer(Modifier.height(3.dp))
        Text(d.rotulo, color = if (d == Destino.PUBLICAR) c.textSecondary else cor, style = MaterialTheme.typography.labelSmall, fontWeight = if (ativo) FontWeight.Bold else FontWeight.Medium, maxLines = 1)
    }
}

/**
 * Barra inferior (compacto): cinco destinos, 76 dp + inset de navegação (v2.0). Publicar é o botão de ação central.
 * O inset de gestos é aplicado aqui uma única vez (quem a usa não deve repeti-lo ao redor dela).
 */
@Composable
fun BarraInferior(atual: Destino, naoLidas: Int = 0, aoEscolher: (Destino) -> Unit) {
    val c = LocalCores.current
    val decor = atributosVisuais().efeitos != null
    Column(Modifier.fillMaxWidth().background(if (decor) c.bgRaised else c.bgSurface).semantics { contentDescription = "Navegação principal" }) {
        Box(Modifier.fillMaxWidth().height(if (decor) 2.dp else 1.dp).background(c.borderSubtle).fileteFestivo(naBase = true))
        Row(Modifier.fillMaxWidth().navigationBarsPadding().height(76.dp).padding(horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Destino.entries.forEach { d -> ItemNavegacao(d, d == atual, naoLidas, Modifier.weight(1f), enfeitePublicar = atual == Destino.INICIO, aoEscolher = aoEscolher) }
        }
    }
}

/** Trilho lateral (largura de janela ≥ 600 dp): mesmos destinos, 80 dp de largura, itens com altura ≥ 64 dp. */
@Composable
fun TrilhoLateral(atual: Destino, naoLidas: Int = 0, aoEscolher: (Destino) -> Unit) {
    val c = LocalCores.current
    Row(Modifier.fillMaxHeight().background(if (atributosVisuais().efeitos != null) c.bgRaised else c.bgSurface).semantics { contentDescription = "Navegação principal" }) {
        Column(
            Modifier.width(80.dp).fillMaxHeight().padding(horizontal = 6.dp, vertical = EstagramSpacing.s3.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp), horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Destino.entries.forEach { d -> ItemNavegacao(d, d == atual, naoLidas, Modifier.fillMaxWidth(), enfeitePublicar = atual == Destino.INICIO, aoEscolher = aoEscolher) }
        }
        Box(Modifier.fillMaxHeight().width(1.dp).background(c.borderSubtle))
    }
}

/** Botão que mostra um indicador de carregamento (e um texto de andamento) enquanto a ação roda; fica desabilitado nesse tempo. */
@Composable
fun BotaoCarregando(texto: String, textoOcupado: String, carregando: Boolean, modifier: Modifier = Modifier, enabled: Boolean = true, aoClicar: () -> Unit) {
    androidx.compose.material3.Button(onClick = aoClicar, enabled = enabled && !carregando, modifier = modifier.heightIn(min = EstagramBrand.targetDp.dp), shape = RoundedCornerShape(EstagramRadius.md.dp)) {
        if (carregando) {
            androidx.compose.material3.CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = LocalCores.current.actionOnPrimary)
            Spacer(Modifier.width(EstagramSpacing.s2.dp))
            Text(textoOcupado)
        } else Text(texto)
    }
}
