package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import br.com.jrlemedev.estagram.design.EstagramRadius
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import br.com.jrlemedev.estagram.pessoas.ListaPessoasViewModel
import br.com.jrlemedev.estagram.pessoas.OrigemPessoas
import br.com.jrlemedev.estagram.pessoas.PerfilViewModel
import br.com.jrlemedev.estagram.instants.InstantsViewModel
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.notificacoes.DestinoNotificacao
import br.com.jrlemedev.estagram.widget.DestinoWidget
import br.com.jrlemedev.estagram.notificacoes.NotificacoesViewModel
import androidx.compose.runtime.mutableIntStateOf
import br.com.jrlemedev.estagram.publicar.PublicarViewModel
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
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
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.rede.PerfilApp

/**
 * Estrutura do app depois do login (UI-UX v1.0): topo com a marca e o avatar (menu da conta), conteúdo do destino
 * escolhido e barra inferior com Início, Pessoas, Publicar, Notificações e Perfil.
 * Só o Início está pronto no Android; os outros destinos avisam e apontam para a versão web.
 */
/** Constrói os ViewModels das telas (são criados dentro da composição, ligados à Activity). */
class FabricaModelos(
    val post: @Composable (String) -> PostViewModel,
    val publicar: @Composable () -> PublicarViewModel,
    val lista: @Composable (OrigemPessoas, Int) -> ListaPessoasViewModel,
    val perfil: @Composable (String, Int) -> PerfilViewModel,
    val notificacoes: NotificacoesViewModel,
    val instants: InstantsViewModel,
    val configuracoes: @Composable () -> br.com.jrlemedev.estagram.configuracoes.ConfiguracoesViewModel,
    val social: br.com.jrlemedev.estagram.rede.FonteSocial,
    val admin: br.com.jrlemedev.estagram.rede.FonteAdmin? = null,
    val eventos: br.com.jrlemedev.estagram.rede.FonteEventos? = null,
    val aniversarios: br.com.jrlemedev.estagram.aniversarios.FonteAniversarios? = null,
    val festivos: br.com.jrlemedev.estagram.festivos.FonteFestivos? = null,
    val conversas: br.com.jrlemedev.estagram.mensagens.ConversasViewModel? = null,
    val conversa: @Composable (String) -> br.com.jrlemedev.estagram.mensagens.ConversaViewModel = { error("sem mensagens") },
)

@Composable
fun TelaPrincipal(
    perfil: PerfilApp, feed: FeedViewModel, imagens: CarregadorImagens, modelos: FabricaModelos,
    aoSair: () -> Unit, aoVerBoasVindas: () -> Unit, conversaInicial: String? = null, aoAbrirConversa: () -> Unit = {},
    eventoInicial: String? = null, aoAbrirEventoInicial: () -> Unit = {},
    destinoInicial: DestinoWidget? = null, aoAbrirDestino: () -> Unit = {},
) {
    val presenca = remember(modelos.social) { PresencaApp(modelos.social) }
    // Um batimento e uma consulta a cada 45 s, só com o app visível (o banco só grava se passaram 20 s do último).
    EnquantoVisivel(presenca) { while (true) { presenca.batimento(); presenca.atualizar(); kotlinx.coroutines.delay(45_000) } }
    LaunchedEffect(presenca.registros) { kotlinx.coroutines.delay(300); presenca.atualizar() }
    androidx.compose.runtime.CompositionLocalProvider(LocalSocial provides modelos.social, LocalAdmin provides modelos.admin, LocalEventos provides modelos.eventos, LocalAniversarios provides modelos.aniversarios, LocalFestivos provides modelos.festivos, LocalPresenca provides presenca, LocalImagens provides imagens) {
        ConteudoPrincipal(perfil, feed, imagens, modelos, aoSair, aoVerBoasVindas, conversaInicial, aoAbrirConversa, eventoInicial, aoAbrirEventoInicial, destinoInicial, aoAbrirDestino)
    }
}

@Composable
private fun ConteudoPrincipal(
    perfil: PerfilApp, feed: FeedViewModel, imagens: CarregadorImagens, modelos: FabricaModelos,
    aoSair: () -> Unit, aoVerBoasVindas: () -> Unit, conversaInicial: String?, aoAbrirConversa: () -> Unit,
    eventoInicial: String?, aoAbrirEventoInicial: () -> Unit,
    destinoInicial: DestinoWidget?, aoAbrirDestino: () -> Unit,
) {
    val c = LocalCores.current
    var destino by rememberSaveable { mutableStateOf(Destino.INICIO) }
    var postAberto by rememberSaveable { mutableStateOf<String?>(null) }
    // Perfil aberto por cima das abas (@usuario) e lista de seguidores/seguindo ("tipo|perfilId|usuario").
    var perfilAberto by rememberSaveable { mutableStateOf<String?>(null) }
    var listaAberta by rememberSaveable { mutableStateOf<String?>(null) }
    var aberturas by rememberSaveable { mutableIntStateOf(0) }
    val estadoFeed by feed.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(estadoFeed.aviso) { estadoFeed.aviso?.let { snack.showSnackbar(it); feed.limparAviso() } }
    val notif = modelos.notificacoes
    val estadoNotif by notif.estado.collectAsState()
    val instants = modelos.instants
    val estadoInstants by instants.estado.collectAsState()
    var instantsAberto by rememberSaveable { mutableStateOf(false) }
    var configAberta by rememberSaveable { mutableStateOf(false) }
    var avisoAberto by rememberSaveable { mutableStateOf(false) }
    var avisosAbertos by rememberSaveable { mutableStateOf(false) }
    // Administração (só admin): guarda a busca inicial (vinda do aviso de pedido de senha).
    var adminAberto by rememberSaveable { mutableStateOf<String?>(null) }
    // Mensagens: "" = caixa de entrada, "cfg" = preferências e bloqueios, outro valor = id da conversa.
    var mensagensAberto by rememberSaveable { mutableStateOf<String?>(null) }
    // Eventos: "" = lista, outro valor = id do evento aberto (o banco confere o acesso ao carregar).
    var eventosAberto by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(eventoInicial) { if (eventoInicial != null && modelos.eventos != null) { eventosAberto = eventoInicial; postAberto = null; aoAbrirEventoInicial() } }
    // Aniversariantes do mês (ticket 69): true = tela aberta por cima das abas.
    var aniversariosAberto by rememberSaveable { mutableStateOf(false) }
    val conversasVm = modelos.conversas
    val estadoConversas = conversasVm?.estado?.collectAsState()?.value
    // Toque no aviso de uma mensagem: abre a conversa (o banco confere o acesso ao carregar).
    LaunchedEffect(conversaInicial) { if (conversaInicial != null && conversasVm != null) { mensagensAberto = conversaInicial; aoAbrirConversa() } }
    // Toque no widget da tela inicial: o post é conferido no servidor (pode ter sido apagado); feed e "+" fecham o que estiver por cima.
    LaunchedEffect(destinoInicial) {
        val d = destinoInicial ?: return@LaunchedEffect
        // Estas telas são desenhadas antes do post: abertas, elas o esconderiam.
        instantsAberto = false; configAberta = false; avisosAbertos = false; adminAberto = null; mensagensAberto = null
        if (d is DestinoWidget.Post) feed.abrirPostPorId(d.id, conferir = true) { postAberto = it }
        else {
            postAberto = null; feed.limparAvulso(); if (perfilAberto != null) feed.fecharAutor()
            perfilAberto = null; listaAberta = null; avisoAberto = false; eventosAberto = null; aniversariosAberto = false
            if (d is DestinoWidget.Feed) { feed.trocarAba(d.aba); destino = Destino.INICIO } else destino = Destino.PUBLICAR
        }
        aoAbrirDestino()
    }
    // Selo da barra: consulta o número a cada 60 s, só com o app visível.
    EnquantoVisivel { while (true) { notif.atualizarContador(); instants.atualizarRecebidos(); conversasVm?.atualizarContador(); kotlinx.coroutines.delay(60_000) } }
    fun abrirPerfil(usuario: String) { aberturas++; listaAberta = null; perfilAberto = usuario }
    val (acoes, janelas) = rememberAcoesDoPost(feed, aoAbrir = { postAberto = it.id }, aoAbrirAutor = { abrirPerfil(it.autorUsuario) }, aoAbrirEvento = { postAberto = null; eventosAberto = it })
    if (avisoAberto) DialogoAviso(pagina = destino.name.lowercase().let { "/$it" }, aoFechar = { avisoAberto = false }, aoEnviado = { avisoAberto = false; feed.avisar("Recebemos seu aviso. Obrigado!") })
    // Instants por cima de tudo (tela cheia, protegida contra captura enquanto um Instant está aberto).
    if (instantsAberto) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) { TelaInstants(instants) { instantsAberto = false } }
        return
    }
    if (avisosAbertos) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) { TelaMeusAvisos { avisosAbertos = false } }
        return
    }
    if (adminAberto != null && perfil.admin) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) { TelaAdmin(aoVoltar = { adminAberto = null }, buscaInicial = adminAberto.orEmpty()) }
        return
    }
    val msg = mensagensAberto
    if (msg != null && conversasVm != null) {
        androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            val largo = maxWidth >= 840.dp && msg != "cfg"
            val detalhe: @Composable () -> Unit = {
                TelaConversa(modelos.conversa(msg), aoVoltar = { conversasVm.atualizarContador(); mensagensAberto = "" }, aoVerPerfil = { u -> mensagensAberto = null; abrirPerfil(u) },
                    aoRemover = { conversasVm.removerLocal(msg); mensagensAberto = "" }, aoTerminarRemocao = { ok -> conversasVm.fimRemocao(msg, ok); conversasVm.atualizarContador() })
            }
            if (largo) {
                // Mestre-detalhe (≥ 840 dp): lista de 260 dp ao lado da conversa aberta.
                Row(Modifier.fillMaxSize()) {
                    Box(Modifier.width(260.dp).fillMaxHeight()) {
                        TelaConversas(conversasVm, aoAbrir = { mensagensAberto = it }, aoConfig = { mensagensAberto = "cfg" }, aoVoltar = { mensagensAberto = null }, ativaId = msg.takeIf { it != "" && it != "cfg" })
                    }
                    Box(Modifier.width(1.dp).fillMaxHeight().background(c.borderSubtle))
                    Box(Modifier.weight(1f).fillMaxHeight()) {
                        if (msg == "" ) {
                            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Selecione uma conversa", color = c.textSecondary) }
                        } else detalhe()
                    }
                }
            } else when {
                msg == "" -> TelaConversas(conversasVm, aoAbrir = { mensagensAberto = it }, aoConfig = { mensagensAberto = "cfg" }, aoVoltar = { mensagensAberto = null })
                msg == "cfg" -> TelaConfigMensagens(conversasVm) { mensagensAberto = "" }
                else -> detalhe()
            }
        }
        return
    }
    if (configAberta) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) { TelaConfiguracoes(modelos.configuracoes()) { configAberta = false } }
        return
    }
    // Tela do post: se o post sumiu da lista (excluído), volta para onde estava.
    val aberto = postAberto?.let { id ->
        (estadoFeed.abas.values.map { it.posts } + listOf(estadoFeed.autor.posts, listOfNotNull(estadoFeed.avulso))).firstNotNullOfOrNull { l -> l.firstOrNull { it.id == id } }
    }
    LaunchedEffect(postAberto, aberto == null) { if (postAberto != null && aberto == null) postAberto = null }
    if (aberto != null) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            val modelo = modelos.post(aberto.id)
            TelaPost(aberto, feed, modelo, imagens, aoAbrirEvento = { postAberto = null; feed.limparAvulso(); eventosAberto = it }) { postAberto = null; feed.limparAvulso() }
        }
        janelas()
        return
    }
    // Aniversariantes do mês por cima das abas (depois do post: "Ver cartão" abre o cartão do dia sobre a lista).
    if (aniversariosAberto && modelos.aniversarios != null) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            TelaAniversarios(
                aoVoltar = { aniversariosAberto = false }, aoAbrirPerfil = { aniversariosAberto = false; abrirPerfil(it) },
                aoAbrirCartao = { id -> feed.abrirPostPorId(id) { postAberto = it } }, aoAbrirPreferencias = { configAberta = true },
            )
        }
        janelas()
        return
    }
    // Eventos por cima das abas (depois do post: ao tocar em "Ver reações e comentários" o post abre sobre os eventos e volta para eles).
    val eventosFonte = modelos.eventos
    if (eventosAberto != null && eventosFonte != null) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            TelaEventos(
                idInicial = eventosAberto.takeIf { it != "" }, ehAdmin = perfil.admin, aoVoltar = { eventosAberto = null },
                aoVerConversa = { id -> feed.abrirPostPorId(id) { postAberto = it } }, aoMudou = { feed.atualizar() },
            )
        }
        janelas()
        return
    }
    val lista = listaAberta?.split("|", limit = 3)?.takeIf { it.size == 3 }
    if (lista != null) {
        val origem = if (lista[0] == "seguidores") OrigemPessoas.Seguidores(lista[1]) else OrigemPessoas.Seguindo(lista[1])
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            TelaListaSeguidores(
                if (lista[0] == "seguidores") "Seguidores de @${lista[2]}" else "Seguindo: @${lista[2]}",
                modelos.lista(origem, aberturas), ::abrirPerfil, aoVoltar = { listaAberta = null },
            )
        }
        return
    }
    val usuarioPerfil = perfilAberto
    if (usuarioPerfil != null) {
        Box(Modifier.fillMaxSize().background(c.bgCanvas).safeDrawingPadding()) {
            TelaPerfil(
                modelos.perfil(usuarioPerfil, aberturas), feed, imagens, acoes,
                aoLista = { tipo, p -> listaAberta = "${tipo.valorApi}|${p.perfil.id}|${p.perfil.usuario}" },
                aoVoltar = { perfilAberto = null; feed.fecharAutor() },
                aoMensagem = if (conversasVm != null) { p -> conversasVm.abrirCom(p.perfil.id) { id -> perfilAberto = null; feed.fecharAutor(); mensagensAberto = id } } else null,
                aoBloquear = if (conversasVm != null) { p, depois -> conversasVm.bloquear(p.perfil.id) { feed.avisar("Pessoa bloqueada."); depois() } } else null,
            )
        }
        janelas()
        return
    }
    // Um só dono dos insets: topo e laterais aqui; o inset de navegação fica na barra inferior (ou no trilho). Com o teclado aberto,
    // a barra some e o conteúdo sobe junto (imePadding), para o botão de enviar nunca ficar escondido.
    val tecladoAberto = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    BoxWithConstraints(Modifier.fillMaxSize().background(c.bgCanvas)) {
        val larguraJanela = maxWidth
        val usaTrilho = larguraJanela >= 600.dp
        val naoLidasNotif = estadoNotif.naoLidas
        val bordas = WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
        Row(Modifier.fillMaxSize().windowInsetsPadding(bordas)) {
            if (usaTrilho) TrilhoLateral(destino, naoLidasNotif) { destino = it }
            Column(Modifier.weight(1f).fillMaxHeight().then(if (tecladoAberto) Modifier.imePadding() else Modifier)) {
                TopoApp(
                    perfil, estadoInstants.pendentes, estadoConversas?.naoLidas ?: 0, conversasVm != null,
                    { instantsAberto = true }, { mensagensAberto = "" },
                    { configAberta = true }, { avisoAberto = true }, { avisosAbertos = true },
                    if (perfil.admin) ({ adminAberto = "" }) else null,
                    if (modelos.eventos != null) ({ eventosAberto = "" }) else null,
                    if (modelos.aniversarios != null) ({ aniversariosAberto = true }) else null, aoVerBoasVindas, aoSair,
                )
                // Em janelas médias o conteúdo fica centralizado, com no máximo 680 dp de largura.
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                    Box(Modifier.fillMaxHeight().widthIn(max = if (usaTrilho) 680.dp else Dp.Unspecified).fillMaxWidth()) {
                        when (destino) {
                            Destino.INICIO -> TelaFeed(feed, perfil.nome, imagens, acoes, aoVerEventos = { eventosAberto = "" }) { destino = Destino.PUBLICAR }
                            Destino.PERFIL -> TelaPerfil(
                                modelos.perfil(perfil.usuario, 0), feed, imagens, acoes,
                                aoLista = { tipo, p -> listaAberta = "${tipo.valorApi}|${p.perfil.id}|${p.perfil.usuario}" },
                                aoVoltar = null,
                                aoEditar = { configAberta = true },
                                rodape = { RodapePerfil({ configAberta = true }, aoVerBoasVindas, aoSair) },
                            )
                            Destino.PESSOAS -> TelaPessoas(modelos.lista(OrigemPessoas.Diretorio, 0), ::abrirPerfil)
                            Destino.PUBLICAR -> TelaPublicar(modelos.publicar()) {
                                feed.atualizar(); feed.avisar("Publicado!"); destino = Destino.INICIO
                            }
                            Destino.NOTIFICACOES -> TelaNotificacoes(notif) { d ->
                                when (d) {
                                    is DestinoNotificacao.Perfil -> abrirPerfil(d.usuario)
                                    is DestinoNotificacao.Post -> feed.abrirPostPorId(d.postId) { postAberto = it }
                                    DestinoNotificacao.Instants -> instantsAberto = true
                                    is DestinoNotificacao.Evento -> if (modelos.eventos != null) eventosAberto = d.eventoId
                                    is DestinoNotificacao.Administracao -> if (perfil.admin) adminAberto = d.usuario
                                    DestinoNotificacao.Nenhum -> Unit
                                }
                            }
                        }
                    }
                }
                SnackbarHost(snack)
                if (!usaTrilho && !tecladoAberto) BarraInferior(destino, naoLidasNotif) { destino = it }
            }
        }
    }
    janelas()
}

@Composable
private fun TopoApp(
    perfil: PerfilApp, instantsPendentes: Int, conversasNaoLidas: Int, temConversas: Boolean,
    aoInstants: () -> Unit, aoConversas: () -> Unit, aoConfig: () -> Unit, aoAviso: () -> Unit, aoMeusAvisos: () -> Unit,
    aoAdmin: (() -> Unit)?, aoEventos: (() -> Unit)?, aoAniversarios: (() -> Unit)?, aoAjuda: () -> Unit, aoSair: () -> Unit,
) {
    val c = LocalCores.current
    var aberto by remember { mutableStateOf(false) }
    val decor = atributosVisuais().efeitos != null
    Column(Modifier.fillMaxWidth().background(if (decor) c.bgRaised else c.bgSurface).faixaSuperiorFestiva()) {
        Row(
            Modifier.fillMaxWidth().height(64.dp).padding(horizontal = EstagramSpacing.s3.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.weight(1f).padding(start = EstagramSpacing.s1.dp)) { LogoCompleto(32.dp) }
            BotaoIcone(
                Icones.Camera,
                if (instantsPendentes > 0) "Instants, ${if (instantsPendentes > 99) "mais de 99" else instantsPendentes} ${if (instantsPendentes == 1) "não vista" else "não vistas"}" else "Instants",
                selo = instantsPendentes, aoClicar = aoInstants,
            )
            if (temConversas) BotaoIcone(
                Icones.Chat,
                if (conversasNaoLidas > 0) "Conversas, ${if (conversasNaoLidas > 99) "mais de 99" else conversasNaoLidas} ${if (conversasNaoLidas == 1) "não lida" else "não lidas"}" else "Conversas",
                selo = conversasNaoLidas, chamar = conversasNaoLidas > 0, aoClicar = aoConversas,
            )
            Box {
                Box(
                    Modifier.size(EstagramBrand.targetDp.dp)
                        .clickable(role = Role.Button, onClickLabel = "Abrir o menu da conta de @${perfil.usuario}") { aberto = true },
                    contentAlignment = Alignment.Center,
                ) { AvatarIniciais(perfil.nome, 36.dp, perfil.id) }
                DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }, containerColor = c.bgRaised, shape = RoundedCornerShape(EstagramRadius.md.dp)) {
                    DropdownMenuItem(text = { Text("@${perfil.usuario}", color = c.textSecondary) }, onClick = { aberto = false }, enabled = false)
                    if (aoEventos != null) ItemMenu("Eventos", Icones.Calendario) { aberto = false; aoEventos() }
                    if (aoAniversarios != null) ItemMenu("Aniversariantes do mês", Icones.Calendario) { aberto = false; aoAniversarios() }
                    ItemMenu("Preferências", Icones.Pessoa) { aberto = false; aoConfig() }
                    ItemMenu("Sugestões e problemas", Icones.Info) { aberto = false; aoAviso() }
                    ItemMenu("Meus avisos", Icones.Info) { aberto = false; aoMeusAvisos() }
                    ItemMenu("Ajuda", Icones.Info) { aberto = false; aoAjuda() }
                    // O servidor continua sendo quem decide; aqui só não mostramos a quem não é admin.
                    if (aoAdmin != null) ItemMenu("Administração", Icones.Escudo) { aberto = false; aoAdmin() }
                    ItemMenu("Desconectar", Icones.Sair) { aberto = false; aoSair() }
                }
            }
        }
        Box(Modifier.fillMaxWidth().height(if (decor) 2.dp else 1.dp).background(c.borderSubtle).fileteFestivo(naBase = true))
    }
}

@Composable
private fun ItemMenu(texto: String, icone: androidx.compose.ui.graphics.vector.ImageVector, aoClicar: () -> Unit) {
    val c = LocalCores.current
    DropdownMenuItem(
        text = { Text(texto, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium) },
        leadingIcon = { Icon(icone, null, tint = c.textSecondary) },
        modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
        onClick = aoClicar,
    )
}

@Composable
private fun EmBreve(titulo: String, texto: String) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxSize().padding(EstagramSpacing.s6.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(titulo, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        Text(texto, color = c.textSecondary)
    }
}

@Composable
private fun RodapePerfil(aoConfig: () -> Unit, aoAjuda: () -> Unit, aoSair: () -> Unit) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Text("2FA e exclusão da conta: use a versão web.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        OutlinedButton(onClick = aoConfig, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Configurações") }
        OutlinedButton(onClick = aoAjuda, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Ajuda") }
        Button(onClick = aoSair, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Desconectar") }
    }
}
