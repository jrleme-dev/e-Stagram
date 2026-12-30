package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.sp
import br.com.jrlemedev.estagram.design.EstagramTemasPost
import br.com.jrlemedev.estagram.design.TemaPostArte
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.graphicsLayer
import kotlinx.coroutines.launch
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.heading
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.border
import androidx.compose.ui.semantics.Role
import br.com.jrlemedev.estagram.design.EstagramBrand
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.eventos.FaixaEventos
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.PostFeed
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Aba Início: abas Seguindo/Geral, caixa de publicar e a lista de posts (puxe para atualizar). */
@Composable
fun TelaFeed(modelo: FeedViewModel, nome: String, imagens: CarregadorImagens, acoes: AcoesCartao, aoVerEventos: () -> Unit = {}, aoPublicar: () -> Unit) {
    val c = LocalCores.current
    val estado by modelo.estado.collectAsState()
    val aba = estado.atual
    // O indicador de "puxar para atualizar" só aparece no gesto, não ao carregar mais posts.
    var puxando by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(aba.carregando) { if (!aba.carregando) puxando = false }
    // Relógio da faixa de eventos: anda enquanto a tela está visível, então "Hoje" nunca fica de ontem e o que terminou sai.
    var agora by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(Instant.now()) }
    EnquantoVisivel { while (true) { agora = Instant.now(); kotlinx.coroutines.delay(60_000) } }
    val proximos = androidx.compose.runtime.remember(estado.proximosEventos, agora) { FaixaEventos.selecionar(estado.proximosEventos, agora) }
    val faixa: (@Composable () -> Unit)? = if (proximos.isEmpty()) null else ({
        FaixaProximosEventos(proximos, agora, aoVerTodos = aoVerEventos, aoAbrir = acoes.aoAbrirEvento, aoLembrete = modelo::atualizarLembreteEvento)
    })
    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        Text(
            "Início", style = MaterialTheme.typography.headlineMedium, color = c.textPrimary,
            modifier = Modifier.padding(start = EstagramSpacing.s4.dp, end = EstagramSpacing.s4.dp, top = EstagramSpacing.s3.dp).semantics { heading() },
        )
        // Abas segmentadas (Geral / Seguindo), 48 dp de altura, estado também por texto e semântica de aba.
        Row(
            Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s3.dp)
                .clip(RoundedCornerShape(EstagramRadius.lg.dp)).background(c.bgRaised).border(1.dp, c.borderSubtle, RoundedCornerShape(EstagramRadius.lg.dp))
                .padding(4.dp).selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            listOf(AbaFeed.GERAL, AbaFeed.SEGUINDO).filter { it in AbaFeed.entries }.forEach { a ->
                val ativa = estado.aba == a
                Box(
                    Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.md.dp))
                        .background(if (ativa) c.selection else androidx.compose.ui.graphics.Color.Transparent)
                        .selectable(selected = ativa, role = Role.Tab, onClick = { modelo.trocarAba(a) }),
                    contentAlignment = Alignment.Center,
                ) { Text(a.rotulo, color = if (ativa) c.actionLink else c.textSecondary, style = MaterialTheme.typography.labelLarge) }
            }
        }
        if (aba.offline) AvisoOffline(aba.salvoEmMs, aba.carregando, modelo::atualizar)
        Box(Modifier.fillMaxSize()) {
            when {
                aba.posts.isEmpty() && aba.carregando -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                aba.posts.isEmpty() && aba.erro != null -> Estado(aba.erro, "Tentar de novo", modelo::atualizar)
                // Quem ainda não segue ninguém também vê os próximos eventos.
                aba.posts.isEmpty() && aba.carregouUmaVez -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(EstagramSpacing.s3.dp)) {
                    if (faixa != null) item(key = "proximos-eventos") { faixa() }
                    item {
                        Box(if (faixa == null) Modifier.fillParentMaxSize() else Modifier.fillMaxWidth()) {
                            Estado(
                                if (estado.aba == AbaFeed.SEGUINDO) "Você ainda não segue ninguém, ou ninguém postou. Veja a aba Geral." else "Ainda não há posts.",
                                "Atualizar", modelo::atualizar,
                            )
                        }
                    }
                }
                else -> PullToRefreshBox(isRefreshing = puxando && aba.carregando, onRefresh = { puxando = true; modelo.atualizar() }) {
                    ListaPosts(nome, aba.posts, aba.proximo != null, aba.carregando, aba.erro, imagens, acoes, faixa, aoPublicar, modelo::carregarMais)
                }
            }
        }
    }
}

private val FORMATO_SALVO: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM 'às' HH:mm")

@Composable
private fun AvisoOffline(salvoEmMs: Long?, carregando: Boolean, aoTentar: () -> Unit) {
    val c = LocalCores.current
    val quando = salvoEmMs?.let { FORMATO_SALVO.format(Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault())) }
    Row(
        Modifier.fillMaxWidth().background(c.bgSurface).padding(horizontal = EstagramSpacing.s4.dp, vertical = EstagramSpacing.s2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        // liveRegion: o leitor de tela avisa que a tela agora mostra posts salvos.
        Text(
            "Sem conexão. Mostrando posts salvos" + (quando?.let { " em $it" } ?: "") + ".",
            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
            modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
        )
        TextButton(onClick = aoTentar, enabled = !carregando) { Text("Tentar de novo") }
    }
}

@Composable
private fun Estado(texto: String, acao: String, aoAcao: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(texto, color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        Button(onClick = aoAcao) { Text(acao) }
    }
}

@Composable
private fun ListaPosts(
    nome: String, posts: List<PostFeed>, temMais: Boolean, carregando: Boolean, erro: String?,
    imagens: CarregadorImagens, acoes: AcoesCartao, faixa: (@Composable () -> Unit)?, aoPublicar: () -> Unit, aoMais: () -> Unit,
) {
    val agora = Instant.now()
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
    ) {
        item { FaixaFestiva() }
        if (faixa != null) item(key = "proximos-eventos") { faixa() }
        item { CaixaCompartilhar(nome, aoPublicar) }
        items(posts, key = { it.id }) { CartaoPost(it, agora, imagens, acoes) }
        item {
            when {
                carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                erro != null -> Estado(erro, "Tentar de novo", aoMais)
                temMais -> TextButton(onClick = aoMais, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
            }
        }
    }
}

/** O que o cartão de post pode pedir a quem o hospeda (feed ou tela do post). */
class AcoesCartao(
    val aoCurtir: (PostFeed) -> Unit,
    /** Escolhe uma reação (a mesma de novo tira). */
    val aoReagir: (PostFeed, br.com.jrlemedev.estagram.rede.Reacao) -> Unit = { _, _ -> },
    /** Duplo toque na imagem: reage com coração só se ainda não reagi. */
    val aoCurtirSe: (PostFeed) -> Unit = {},
    val aoAbrir: (PostFeed) -> Unit,
    val aoEditar: (PostFeed) -> Unit,
    val aoExcluir: (PostFeed) -> Unit,
    val aoDenunciar: (PostFeed) -> Unit,
    val aoAbrirAutor: (PostFeed) -> Unit = {},
    val aoVotar: (PostFeed, String, () -> Unit) -> Unit = { _, _, fim -> fim() },
    /** Abre o detalhe do evento (post de evento). */
    val aoAbrirEvento: (String) -> Unit = {},
    /** Abre a janela do lembrete do evento. */
    val aoLembrarEvento: (PostFeed) -> Unit = {},
)

@Composable
fun CartaoPost(p: PostFeed, agora: Instant, imagens: CarregadorImagens, acoes: AcoesCartao, abrirAoToque: Boolean = true) {
    val c = LocalCores.current
    val caminhos = p.imagens.take(4).map { it.path }
    // Carrega as imagens deste post quando o cartão aparece (a lista é preguiçosa, então só as visíveis são pedidas).
    val bitmaps by produceState<List<ImageBitmap?>>(List(caminhos.size) { null }, caminhos) {
        if (caminhos.isNotEmpty()) value = imagens.carregar(caminhos, larguraMaxPx = 1080)
    }
    val forma = RoundedCornerShape(EstagramRadius.lg.dp)
    var ampliada by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf<Int?>(null) }
    ampliada?.let { ImagemAmpliada(p.imagens, bitmaps, it) { ampliada = null } }
    val ev = p.evento
    val ag = p.agenda
    val an = p.aniversario
    val doSistema = ev != null || ag != null || an != null
    // Tema do post (ticket 68): post de membro, com ou sem enquete (nunca evento, aviso da Agenda ou aniversário); id desconhecido = post normal.
    val tema = if (doSistema) null else EstagramTemasPost.porId(p.tema)
    val corTema = tema?.cor(LocalEscuro.current)
    val formaCartao = if (tema != null) RoundedCornerShape(23.dp) else forma
    androidx.compose.runtime.CompositionLocalProvider(LocalMotivoCartao provides (doSistema && atributosVisuais().let { it.efeitos == br.com.jrlemedev.estagram.festivos.Etapa.DOIS && it.festivo !in setOf("trabalhador", "junina") })) {
    Box(
        Modifier.fillMaxWidth()
            // Evento ativo e aviso da Agenda no feed (não na tela do post): moldura animada. A sombra precisa vir antes do recorte.
            .destaqueEvento(ativo = abrirAoToque && ((ev != null && ev.estado == "ativo") || ag != null), forma = forma)
            .background(if (corTema != null) lerp(c.bgSurface, corTema, 0.06f) else c.bgSurface, formaCartao)
            .border(1.dp, if (corTema != null) lerp(c.borderSubtle, corTema, 0.43f) else linhaDoCartao(), formaCartao).clip(formaCartao)
            .then(if (tema == null) Modifier.fileteFestivo(inset = 16.dp) else Modifier)
            .then(if (doSistema) Modifier.motivoFestivo() else Modifier)
            .then(
                if (!abrirAoToque) Modifier
                else if (ev != null) Modifier.clickable(role = Role.Button, onClickLabel = "Abrir o evento") { acoes.aoAbrirEvento(ev.id) }
                else Modifier.clickable(role = Role.Button, onClickLabel = "Abrir o post e os comentários") { acoes.aoAbrir(p) },
            )
    ) {
    if (tema != null && corTema != null) DecoracaoTema(tema, corTema, p.id)
    Column(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // Post de evento ou aviso da Agenda: só o conteúdo do sistema (sem autor nem menu de post); as reações e os comentários ficam no rodapé abaixo.
        if (ev != null) CorpoEventoFeed(ev, p.imagens, bitmaps, agora, aoAbrir = { acoes.aoAbrirEvento(ev.id) }, aoLembrar = { acoes.aoLembrarEvento(p) })
        else if (ag != null) CorpoAvisoAgendaFeed(ag)
        else if (an != null) CorpoCartaoAniversario(p.id, an, real = true)
        else Row(verticalAlignment = Alignment.Top) {
            AvatarIniciais(p.autorNome, 44.dp, p.autorId)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                // Nome, @usuário e tempo na mesma linha (como na prancha); o cargo vai embaixo e o menu de três pontos à direita.
                val linha = androidx.compose.ui.text.buildAnnotatedString {
                    pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, color = c.textPrimary))
                    append(p.autorNome)
                    pop()
                    pushStyle(androidx.compose.ui.text.SpanStyle(color = c.textSecondary))
                    append(" @${p.autorUsuario} · ${Tempo.relativo(p.criadoEm, agora)}")
                    if (p.editadoEm != null) append(" · editado")
                    pop()
                }
                Text(
                    linha, style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.heightIn(min = 24.dp).clickable(role = Role.Button, onClickLabel = "Abrir o perfil de @${p.autorUsuario}") { acoes.aoAbrirAutor(p) },
                )
                p.autorCargo?.takeIf { it.isNotBlank() }?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
            }
            // O motivo do tema fica entre o nome e o menu; este espaço o reserva.
            if (tema != null) Spacer(Modifier.width(TAMANHO_MOTIVO_TEMA.dp + 4.dp))
            MenuPost(p, agora, acoes)
        }
        if (tema != null && corTema != null) SeloTema(tema, corTema)
        // Texto do post é sempre exibido como texto puro (Compose não interpreta HTML nem links).
        // Post só de texto com tema: texto maior e em negrito (layout do protótipo).
        if (!doSistema && p.texto.isNotBlank()) TextoComMencoes(
            p.texto, c.textPrimary,
            if (tema != null && p.imagens.isEmpty()) MaterialTheme.typography.bodyLarge.copy(
                fontSize = 20.sp, lineHeight = 28.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, letterSpacing = (-0.55).sp,
            ) else MaterialTheme.typography.bodyLarge,
        )
        if (!doSistema) p.enquete?.let { CartaoEnquete(it, p.ehMeu, agora) { opcao, fim -> acoes.aoVotar(p, opcao, fim) } }
        var coracao by androidx.compose.runtime.remember { androidx.compose.runtime.mutableIntStateOf(0) }
        if (!doSistema) Box {
            // Duplo toque na imagem curte (nunca descurte); toque simples amplia.
            GradeImagens(
                p.imagens, bitmaps, aoAbrirImagem = { ampliada = it },
                aoDuploToque = { acoes.aoCurtirSe(p); coracao++ },
            )
            if (coracao > 0) CoracaoDoToque(coracao, Modifier.align(Alignment.Center))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
            BotaoReacao(
                resumo = p.resumo, aoAlternar = { acoes.aoCurtir(p) }, aoEscolher = { acoes.aoReagir(p, it) }, alvo = "post" to p.id,
            )
            BotaoContagem(Icones.Comentario, p.comentarios, c.textSecondary, rotulo = "Ver comentários", descricao = "${p.comentarios} comentários") { acoes.aoAbrir(p) }
        }
    }
    }
    }
}

/** Tamanho (dp) do motivo animado do tema no cartão (66 px no protótipo para telas estreitas). */
private const val TAMANHO_MOTIVO_TEMA = 64

/** Fundo do cartão com tema: grafismo, filete de 4 dp e motivo animado no canto, atrás do conteúdo. Só decoração (fora da acessibilidade). */
@Composable
private fun BoxScope.DecoracaoTema(tema: TemaPostArte, cor: Color, chave: String) {
    GrafismoTemaPost(tema, cor, chave, Modifier.align(Alignment.TopEnd).fillMaxWidth(0.42f).widthIn(max = 266.dp).height(124.dp))
    Box(
        Modifier.align(Alignment.TopStart).fillMaxWidth().height(4.dp)
            .background(Brush.horizontalGradient(listOf(cor, lerp(LocalCores.current.bgSurface, cor, 0.30f), cor))),
    )
    // Menu de três pontos no canto: o motivo recua 48 dp para não ficar debaixo dele.
    MotivoTemaPost(
        tema, chave, TAMANHO_MOTIVO_TEMA.dp,
        Modifier.align(Alignment.TopEnd).padding(top = EstagramSpacing.s4.dp + 6.dp, end = EstagramSpacing.s4.dp + EstagramBrand.targetDp.dp - 8.dp),
    )
}

/** Selo do tema: ícone linear e o nome em texto (a cor sozinha não identifica o tema). */
@Composable
private fun SeloTema(tema: TemaPostArte, cor: Color) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(20.dp)
    Row(
        Modifier.background(lerp(c.bgSurface, cor, 0.04f), forma).border(1.dp, cor.copy(alpha = 0.30f), forma).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        IconeSeloTema(tema, cor, 16.dp, Modifier.clearAndSetSemantics { })
        Text(tema.nome, color = cor, fontSize = 13.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
    }
}

/** Menu "…": o autor edita (só na janela de 30 minutos, que o banco confere de novo) e exclui; os outros denunciam. */
@Composable
private fun MenuPost(p: PostFeed, agora: Instant, acoes: AcoesCartao) {
    val c = LocalCores.current
    var aberto by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    Box {
        Box(
            Modifier.size(EstagramBrand.targetDp.dp)
                .clickable(role = Role.Button, onClickLabel = "Abrir as opções do post") { aberto = true },
            contentAlignment = Alignment.Center,
        ) { Icon(Icones.Opcoes, null, tint = c.textSecondary, modifier = Modifier.size(22.dp)) }
        DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }, containerColor = c.bgSurface) {
            if (p.ehMeu) {
                if (podeEditar(p.criadoEm, agora)) {
                    DropdownMenuItem(text = { Text("Editar", color = c.textPrimary) }, onClick = { aberto = false; acoes.aoEditar(p) })
                }
                DropdownMenuItem(text = { Text("Excluir", color = c.statusError) }, onClick = { aberto = false; acoes.aoExcluir(p) })
            } else {
                DropdownMenuItem(text = { Text("Denunciar", color = c.textPrimary) }, onClick = { aberto = false; acoes.aoDenunciar(p) })
            }
        }
    }
}

/** Só uma dica da tela: o banco recusa a edição depois de 30 minutos, com ou sem este botão. */
internal fun podeEditar(criadoEmIso: String, agora: Instant): Boolean = try {
    java.time.Duration.between(java.time.OffsetDateTime.parse(criadoEmIso).toInstant(), agora).seconds in 0..30 * 60
} catch (_: Exception) { false }

@Composable
private fun BotaoContagem(
    icone: androidx.compose.ui.graphics.vector.ImageVector, n: Int, cor: androidx.compose.ui.graphics.Color,
    rotulo: String, descricao: String, aoClicar: () -> Unit,
) {
    Row(
        Modifier.heightIn(min = EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.sm.dp))
            .clickable(role = Role.Button, onClickLabel = rotulo, onClick = aoClicar)
            .padding(horizontal = EstagramSpacing.s2.dp)
            .semantics(mergeDescendants = true) { contentDescription = descricao },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icone, null, tint = cor, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(EstagramSpacing.s2.dp))
        Text("$n", color = LocalCores.current.textSecondary, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Coração que cresce e some no meio da imagem ao curtir com duplo toque. */
@Composable
private fun CoracaoDoToque(disparo: Int, modifier: Modifier) {
    val alfa = androidx.compose.runtime.remember(disparo) { androidx.compose.animation.core.Animatable(0f) }
    val escala = androidx.compose.runtime.remember(disparo) { androidx.compose.animation.core.Animatable(0.4f) }
    androidx.compose.runtime.LaunchedEffect(disparo) {
        kotlinx.coroutines.coroutineScope {
            launch { escala.animateTo(1.1f, androidx.compose.animation.core.tween(220)); escala.animateTo(1f, androidx.compose.animation.core.tween(120)) }
            launch { alfa.animateTo(1f, androidx.compose.animation.core.tween(120)); kotlinx.coroutines.delay(380); alfa.animateTo(0f, androidx.compose.animation.core.tween(260)) }
        }
    }
    Icon(
        Icones.CoracaoCheio, null, tint = LocalCores.current.socialLike,
        modifier = modifier.size(88.dp).graphicsLayer { this.alpha = alfa.value; scaleX = escala.value; scaleY = escala.value },
    )
}
