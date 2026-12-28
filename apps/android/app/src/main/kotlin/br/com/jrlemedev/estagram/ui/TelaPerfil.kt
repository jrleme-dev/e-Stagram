package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import kotlinx.coroutines.launch
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.rede.PostFeed
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.pessoas.PerfilViewModel
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.PerfilCompleto
import br.com.jrlemedev.estagram.rede.TipoLista
import java.time.Instant

/**
 * Perfil de uma pessoa (UI-UX Perfil v1.0): capa, avatar sobreposto, números, ações por permissão, abas
 * Publicações/Mídias e lista/grade, com os mesmos posts e ações do feed.
 * [aoVoltar] é nulo no perfil da aba Perfil (a própria pessoa), onde [rodape] traz Ajuda e Desconectar
 * e [aoEditar] leva às Preferências (onde nome, @usuário, bio e foto já são editados).
 */
@Composable
fun TelaPerfil(
    modelo: PerfilViewModel, feed: FeedViewModel, imagens: CarregadorImagens, acoes: AcoesCartao,
    aoLista: (TipoLista, PerfilCompleto) -> Unit, aoVoltar: (() -> Unit)?, rodape: (@Composable () -> Unit)? = null,
    aoMensagem: ((PerfilCompleto) -> Unit)? = null, aoBloquear: ((PerfilCompleto, () -> Unit) -> Unit)? = null,
    aoEditar: (() -> Unit)? = null,
) {
    val c = LocalCores.current
    if (aoVoltar != null) BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val ef by feed.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val perfilId = s.perfil?.perfil?.id
    LaunchedEffect(perfilId) { if (perfilId != null) feed.abrirAutor(perfilId) }
    val agora = Instant.now()
    var confirmaBloqueio by remember { mutableStateOf(false) }
    val pBloqueio = s.perfil
    if (confirmaBloqueio && pBloqueio != null && aoBloquear != null) AlertDialog(
        onDismissRequest = { confirmaBloqueio = false },
        title = { Text("Bloquear @${pBloqueio.perfil.usuario}?") },
        text = { Text("Vocês deixam de se seguir, e nenhum dos dois consegue mandar mensagem, seguir ou marcar o outro. Dá para desbloquear em Conversas, nas preferências.") },
        confirmButton = { TextButton(onClick = { confirmaBloqueio = false; aoBloquear(pBloqueio) { modelo.carregar() } }) { Text("Bloquear", color = c.statusError) } },
        dismissButton = { TextButton(onClick = { confirmaBloqueio = false }) { Text("Cancelar") } },
    )
    // Filtro e visão sobrevivem à rotação; a visão não é dado pessoal.
    var soMidias by rememberSaveable { mutableStateOf(false) }
    var emGrade by rememberSaveable { mutableStateOf(false) }
    val lista = rememberLazyListState()
    val escopo = rememberCoroutineScope()

    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        if (aoVoltar != null) {
            Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
                Text("Perfil", style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                s.carregando && s.perfil == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                s.naoEncontrado -> Mensagem("Este perfil não está disponível.", null, {})
                s.perfil == null -> Mensagem(s.erro ?: "Não foi possível carregar o perfil.", "Tentar de novo", modelo::carregar)
                else -> {
                    val p = s.perfil!!
                    val autor = ef.autor
                    val visiveis = if (soMidias) autor.posts.filter { it.imagens.isNotEmpty() } else autor.posts
                    // Mídias é só um filtro sobre os posts já paginados: sem nenhuma na primeira página, busca as seguintes
                    // sozinho (até 5 por troca de filtro) em vez de mostrar "vazio" com posts ainda por carregar.
                    var automaticas by remember(soMidias) { mutableStateOf(0) }
                    LaunchedEffect(soMidias, visiveis.size, autor.proximo, autor.carregando, autor.erro) {
                        if (soMidias && visiveis.isEmpty() && autor.proximo != null && !autor.carregando && autor.erro == null && automaticas < 5) {
                            automaticas += 1; feed.maisDoAutor()
                        }
                    }
                    LazyColumn(
                        Modifier.fillMaxSize(), state = lista,
                        contentPadding = PaddingValues(EstagramSpacing.s3.dp),
                        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
                    ) {
                        item {
                            Cabecalho(
                                p, aoSeguir = modelo::alternarSeguir, aoLista = { aoLista(it, p) },
                                aoMensagem = aoMensagem?.let { f -> { f(p) } },
                                aoBloquear = if (aoBloquear != null) ({ confirmaBloqueio = true }) else null,
                                aoEditar = aoEditar,
                                aoPublicacoes = { escopo.launch { lista.animateScrollToItem(if (rodape != null) 2 else 1) } },
                            )
                        }
                        if (rodape != null) item { rodape() }
                        item { Ferramentas(soMidias, { soMidias = it }, emGrade, { emGrade = it }) }
                        if (emGrade) {
                            items(visiveis.chunked(2), key = { linha -> linha.first().id }) { linha ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                                    linha.forEach { post -> Miniatura(post, imagens, { acoes.aoAbrir(post) }, Modifier.weight(1f)) }
                                    if (linha.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        } else {
                            items(visiveis, key = { it.id }) { CartaoPost(it, agora, imagens, acoes) }
                        }
                        item {
                            when {
                                autor.carregando || (soMidias && visiveis.isEmpty() && autor.proximo != null && autor.erro == null) ->
                                    Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                                autor.erro != null -> Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(autor.erro, color = c.textSecondary)
                                    Button(onClick = feed::recarregarAutor) { Text("Tentar de novo") }
                                }
                                autor.proximo != null -> TextButton(onClick = feed::maisDoAutor, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
                                autor.carregouUmaVez && visiveis.isEmpty() -> Text(
                                    if (soMidias) "Nenhuma mídia. As publicações com imagens aparecem aqui." else "Ainda não há publicações.",
                                    color = c.textSecondary,
                                )
                            }
                        }
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
    }
}

/** Cartão do perfil: capa decorativa (só tokens), avatar sobreposto, identidade, ações e números. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Cabecalho(
    p: PerfilCompleto, aoSeguir: () -> Unit, aoLista: (TipoLista) -> Unit, aoMensagem: (() -> Unit)?, aoBloquear: (() -> Unit)?,
    aoEditar: (() -> Unit)?, aoPublicacoes: () -> Unit,
) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(15.dp)
    Column(Modifier.fillMaxWidth().background(c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).clip(forma)) {
        val fundo = Brush.linearGradient(listOf(c.selection, c.bgRaised, lerp(c.bgRaised, c.accentInfo, 0.22f)))
        val traco = c.actionLink.copy(alpha = 0.14f)
        // Decorativa: aneis em baixa opacidade; sem rotulo para leitores de tela.
        Canvas(Modifier.fillMaxWidth().height(126.dp).background(fundo).clearAndSetSemantics { }) {
            val centro = Offset(size.width * 0.86f, size.height * 0.48f)
            drawCircle(traco, radius = 130.dp.toPx(), center = centro, style = Stroke(1.dp.toPx()))
            drawCircle(c.accentInfo.copy(alpha = 0.16f), radius = 105.dp.toPx(), center = centro, style = Stroke(1.dp.toPx()))
            drawCircle(traco, radius = 78.dp.toPx(), center = centro, style = Stroke(1.dp.toPx()))
        }
        Column(Modifier.fillMaxWidth().padding(horizontal = EstagramSpacing.s3.dp).padding(bottom = EstagramSpacing.s3.dp)) {
            Box(
                Modifier.offset(y = (-40).dp).size(88.dp).background(c.bgSurface, CircleShape),
                contentAlignment = Alignment.Center,
            ) { AvatarIniciais(p.perfil.nome, 80.dp, p.perfil.id) }
            Column(Modifier.offset(y = (-32).dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
                Text(p.perfil.nome, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = c.textPrimary, modifier = Modifier.semantics { heading() })
                Text("@${p.perfil.usuario}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
                // Texto puro: a bio nunca é interpretada como HTML nem como link.
                if (p.perfil.bio.isNotBlank()) Text(p.perfil.bio, color = c.textSecondary, modifier = Modifier.padding(top = EstagramSpacing.s1.dp))
                val detalhe = listOfNotNull(p.perfil.cargo?.takeIf { it.isNotBlank() }, p.perfil.setor?.takeIf { it.isNotBlank() }).joinToString(" · ")
                if (detalhe.isNotEmpty()) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icones.Escudo, null, tint = c.actionLink, modifier = Modifier.size(16.dp))
                    Text(detalhe, color = c.textMuted, style = MaterialTheme.typography.bodySmall)
                }
                // Aniversário (ticket 69): o banco só devolve para a própria pessoa e para seguidores mútuos; sem retorno, nada aparece.
                val aniv = LocalAniversarios.current
                val dataAniv by androidx.compose.runtime.produceState<br.com.jrlemedev.estagram.aniversarios.DataAniversario?>(null, p.perfil.id, aniv) {
                    value = try { aniv?.aniversarioDoPerfil(p.perfil.id) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { null }
                }
                dataAniv?.let { d ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icones.Calendario, null, tint = c.actionLink, modifier = Modifier.size(16.dp))
                        Text("Aniversário: ${br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios.rotulo(d)}", color = c.textMuted, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            // Mesmo cabeçalho para o próprio perfil e o de outras pessoas; só as ações mudam (o banco confere cada uma).
            FlowRow(
                Modifier.fillMaxWidth().offset(y = (-20).dp),
                horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
            ) {
                if (p.ehEu) {
                    if (aoEditar != null) Button(onClick = aoEditar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) {
                        Icon(Icones.Lapis, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text("Editar perfil")
                    }
                } else {
                    BotaoSeguir(p.euSigo, p.perfil.usuario, aoSeguir)
                    // Só quem se segue mutuamente pode trocar mensagens (o banco confere de novo ao abrir).
                    if (p.euSigo && p.meSegue && aoMensagem != null) {
                        OutlinedButton(onClick = aoMensagem, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Mensagem") }
                    }
                    if (aoBloquear != null) TextButton(onClick = aoBloquear, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Bloquear", color = c.statusError) }
                }
            }
            Box(Modifier.fillMaxWidth().offset(y = (-12).dp).height(1.dp).background(c.borderSubtle))
            Row(Modifier.fillMaxWidth().offset(y = (-8).dp)) {
                Contador(p.publicacoes, if (p.publicacoes == 1) "Publicação" else "Publicações", Modifier.weight(1f), aoPublicacoes)
                Box(Modifier.width(1.dp).height(44.dp).background(c.borderSubtle).align(Alignment.CenterVertically))
                Contador(p.seguidores, if (p.seguidores == 1) "Seguidor" else "Seguidores", Modifier.weight(1f)) { aoLista(TipoLista.SEGUIDORES) }
                Box(Modifier.width(1.dp).height(44.dp).background(c.borderSubtle).align(Alignment.CenterVertically))
                Contador(p.seguindo, "Seguindo", Modifier.weight(1f)) { aoLista(TipoLista.SEGUINDO) }
            }
        }
    }
}

@Composable
private fun Contador(valor: Int, rotulo: String, modifier: Modifier, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Column(
        modifier.heightIn(min = EstagramBrand.targetDp.dp)
            .clickable(role = Role.Button, onClickLabel = "Ver $rotulo", onClick = aoClicar)
            .semantics(mergeDescendants = true) { contentDescription = "$valor $rotulo" },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text("$valor", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = c.textPrimary)
        Text(rotulo, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
    }
}

/** Abas Publicações/Mídias e alternância lista/grade (alvos de 48 dp, estado também por semântica, não só por cor). */
@Composable
private fun Ferramentas(soMidias: Boolean, aoFiltrar: (Boolean) -> Unit, emGrade: Boolean, aoVisao: (Boolean) -> Unit) {
    val c = LocalCores.current
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Aba("Publicações", null, !soMidias) { aoFiltrar(false) }
            Aba("Mídias", Icones.Imagem, soMidias) { aoFiltrar(true) }
        }
        Row(
            Modifier.border(1.dp, c.borderSubtle, RoundedCornerShape(11.dp)).background(c.bgSurface, RoundedCornerShape(11.dp)).padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Visao(Icones.Lista, "Visualização em lista", !emGrade) { aoVisao(false) }
            Visao(Icones.Grade, "Visualização em grade", emGrade) { aoVisao(true) }
        }
    }
}

@Composable
private fun Aba(rotulo: String, icone: androidx.compose.ui.graphics.vector.ImageVector?, ativa: Boolean, aoClicar: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(10.dp)
    Row(
        Modifier.heightIn(min = EstagramBrand.targetDp.dp).clip(forma).background(if (ativa) c.selection else androidx.compose.ui.graphics.Color.Transparent)
            .selectable(selected = ativa, role = Role.Tab, onClick = aoClicar).padding(horizontal = EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (icone != null) Icon(icone, null, tint = if (ativa) c.actionLink else c.textMuted, modifier = Modifier.size(18.dp))
        Text(rotulo, color = if (ativa) c.actionLink else c.textMuted, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun Visao(icone: androidx.compose.ui.graphics.vector.ImageVector, descricao: String, ativa: Boolean, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Box(
        Modifier.size(EstagramBrand.targetDp.dp - 6.dp).clip(RoundedCornerShape(8.dp)).background(if (ativa) c.selection else androidx.compose.ui.graphics.Color.Transparent)
            .selectable(selected = ativa, role = Role.RadioButton, onClick = aoClicar).semantics { contentDescription = descricao },
        contentAlignment = Alignment.Center,
    ) { Icon(icone, null, tint = if (ativa) c.actionLink else c.textMuted, modifier = Modifier.size(20.dp)) }
}

/** Miniatura quadrada da grade: recorta só a prévia (a imagem inteira aparece no post). Abre o post com todas as interações. */
@Composable
private fun Miniatura(p: PostFeed, imagens: CarregadorImagens, aoAbrir: () -> Unit, modifier: Modifier) {
    val c = LocalCores.current
    val caminho = p.imagens.firstOrNull()?.path
    val bitmap by produceState<ImageBitmap?>(null, caminho) {
        value = if (caminho != null) imagens.carregar(listOf(caminho), larguraMaxPx = 540).firstOrNull() else null
    }
    val forma = RoundedCornerShape(13.dp)
    val resumo = p.texto.ifBlank { p.imagens.firstOrNull()?.alt ?: "Publicação" }.take(70)
    Box(
        modifier.aspectRatio(1f).clip(forma).background(c.bgSurface).border(1.dp, c.borderSubtle, forma)
            .clickable(role = Role.Button, onClickLabel = "Abrir publicação", onClick = aoAbrir)
            .semantics { contentDescription = "Abrir publicação: $resumo" },
    ) {
        val b = bitmap
        if (b != null) Image(b, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else if (caminho == null) Text(
            p.texto, color = c.textPrimary, fontWeight = FontWeight.SemiBold, maxLines = 6, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.Center).padding(EstagramSpacing.s4.dp),
        )
        val sobreImagem = caminho != null
        Row(
            Modifier.align(Alignment.BottomStart).fillMaxWidth()
                .background(if (sobreImagem) c.bgCanvas.copy(alpha = 0.72f) else c.bgSurface)
                .padding(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp),
            horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s4.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icones.Coracao, null, tint = c.textSecondary, modifier = Modifier.size(16.dp)); Text("${p.curtidas}", color = c.textPrimary, style = MaterialTheme.typography.labelMedium)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icones.Comentario, null, tint = c.textSecondary, modifier = Modifier.size(16.dp)); Text("${p.comentarios}", color = c.textPrimary, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun Mensagem(texto: String, acao: String?, aoAcao: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(texto, color = LocalCores.current.textSecondary)
        if (acao != null) { Spacer(Modifier.size(EstagramSpacing.s4.dp)); Button(onClick = aoAcao) { Text(acao) } }
    }
}
