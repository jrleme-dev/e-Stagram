package br.com.jrlemedev.estagram

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import br.com.jrlemedev.estagram.boasvindas.BoasVindasPrefs
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.configuracoes.ConfiguracoesViewModel
import br.com.jrlemedev.estagram.imagem.PerfilImagem
import br.com.jrlemedev.estagram.instants.InstantsViewModel
import br.com.jrlemedev.estagram.notificacoes.NotificacoesViewModel
import br.com.jrlemedev.estagram.pessoas.ListaPessoasViewModel
import br.com.jrlemedev.estagram.pessoas.PerfilViewModel
import br.com.jrlemedev.estagram.mensagens.ConversaViewModel
import br.com.jrlemedev.estagram.mensagens.ConversasViewModel
import br.com.jrlemedev.estagram.ui.FabricaModelos
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.publicar.PublicarViewModel
import br.com.jrlemedev.estagram.imagem.ProcessadorImagemAndroid
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.EstadoSessao
import br.com.jrlemedev.estagram.sessao.SessaoViewModel
import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.rede.observarRede
import br.com.jrlemedev.estagram.sessao.PreferenciasAcesso
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.flow.Flow
import br.com.jrlemedev.estagram.ui.TelaRecuperarSenha
import br.com.jrlemedev.estagram.ui.EstagramTema
import br.com.jrlemedev.estagram.ui.LocalCores
import br.com.jrlemedev.estagram.ui.TelaBoasVindas
import br.com.jrlemedev.estagram.ui.TelaCarregando
import br.com.jrlemedev.estagram.ui.TelaEntrar
import br.com.jrlemedev.estagram.ui.TelaPrincipal
import br.com.jrlemedev.estagram.ui.TelaMfa
import br.com.jrlemedev.estagram.ui.TelaSemConexao
import br.com.jrlemedev.estagram.widget.DestinoWidget

class MainActivity : ComponentActivity() {
    /** Conversa pedida pelo toque num aviso de mensagem (UUID conferido); a tela principal abre e zera. */
    private var conversaPendente by androidx.compose.runtime.mutableStateOf<String?>(null)
    private var eventoPendente by androidx.compose.runtime.mutableStateOf<String?>(null)
    /** Toque no widget (conferido por DestinoWidget); a tela principal abre e zera. */
    private var destinoPendente by androidx.compose.runtime.mutableStateOf<DestinoWidget?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val api = (application as EstagramApp).api
        val app = application as EstagramApp
        lerConversa(intent)
        // Recriar a tela ou voltar pelos apps recentes repete o Intent antigo: o toque no widget só vale uma vez.
        val doHistorico = (intent?.flags ?: 0) and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (savedInstanceState == null && !doHistorico) lerDestino(intent)
        setContent {
            var modoTema by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(app.tema.ler()) }
            val festivos = app.festivos
            // Virada do dia e volta ao app: recalcula o tema (data de Brasília).
            androidx.compose.runtime.LaunchedEffect(Unit) { while (true) { festivos.recalcular(); kotlinx.coroutines.delay(60_000) } }
            val ciclo = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
            androidx.compose.runtime.DisposableEffect(ciclo) {
                val ouvinte = androidx.lifecycle.LifecycleEventObserver { _, ev -> if (ev == androidx.lifecycle.Lifecycle.Event.ON_RESUME) festivos.recalcular() }
                ciclo.addObserver(ouvinte); onDispose { ciclo.removeObserver(ouvinte) }
            }
            androidx.compose.runtime.CompositionLocalProvider(br.com.jrlemedev.estagram.ui.LocalControleFestivo provides festivos) {
            EstagramTema(modoTema, { modoTema = it; app.tema.salvar(it); app.widgets.redesenhar() }, festivos.festivo) { Raiz(api, app.boasVindas, app.acesso, app.cache, app.imagens, app.push, conversaPendente, { conversaPendente = null }, eventoPendente, { eventoPendente = null }, destinoPendente, { destinoPendente = null }) }
            }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        lerConversa(intent)
        lerDestino(intent)
    }

    private fun lerConversa(intent: android.content.Intent?) {
        val id = intent?.getStringExtra(EXTRA_CONVERSA)
        if (id != null && br.com.jrlemedev.estagram.push.ValidacaoPush.UUID_CONVERSA.matches(id)) conversaPendente = id
        // Aviso de evento: só o id (UUID conferido) vira destino; o banco decide o acesso ao abrir.
        val ev = intent?.getStringExtra(EXTRA_EVENTO)
        if (ev != null && br.com.jrlemedev.estagram.push.ValidacaoPush.UUID_CONVERSA.matches(ev)) eventoPendente = ev
    }

    private fun lerDestino(intent: android.content.Intent?) { DestinoWidget.decodificar(intent?.getStringExtra(EXTRA_DESTINO))?.let { destinoPendente = it } }

    companion object { const val EXTRA_DESTINO = "destino"; const val EXTRA_CONVERSA = "conversa"; const val EXTRA_EVENTO = "evento" }
}

private fun <T : ViewModel> fabrica(criar: () -> T) = object : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <V : ViewModel> create(modelClass: Class<V>): V = criar() as V
}

@Composable
private fun Raiz(api: SupabaseApi, boasVindas: BoasVindasPrefs, acesso: PreferenciasAcesso, cache: CacheLocal, imagens: br.com.jrlemedev.estagram.rede.CarregadorImagens, push: br.com.jrlemedev.estagram.push.ControladorPush,
    conversaPendente: String? = null, aoAbrirConversa: () -> Unit = {},
    eventoPendente: String? = null, aoAbrirEvento: () -> Unit = {},
    destinoPendente: DestinoWidget? = null, aoAbrirDestino: () -> Unit = {},
) {
    val contexto = LocalContext.current
    val widgets = androidx.compose.runtime.remember { (contexto.applicationContext as EstagramApp).widgets }
    val sessao: SessaoViewModel = viewModel(factory = fabrica { SessaoViewModel(api, acesso, cache, antesDeSair = push::desligar, aoEncerrar = widgets::saindo) })
    val conectado: Flow<Boolean> = androidx.compose.runtime.remember { observarRede(contexto) }
    val estado by sessao.estado.collectAsState()
    // Saiu da conta: as imagens que estavam na memória vão embora junto.
    androidx.compose.runtime.LaunchedEffect(estado is EstadoSessao.Deslogado) { if (estado is EstadoSessao.Deslogado) imagens.limpar() }
    // Manutenção: o endereço público de estado responde 503 enquanto o servidor está sendo atualizado.
    val status = androidx.compose.runtime.remember { br.com.jrlemedev.estagram.rede.StatusServico(BuildConfig.STATUS_URL) }
    var emManutencao by androidx.compose.runtime.remember { mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(estado is EstadoSessao.SemConexao || emManutencao) {
        // Ao abrir e ao cair em "sem conexão" confere uma vez; em manutenção, confere a cada 30 s até voltar.
        do {
            emManutencao = status.emManutencao()
            if (emManutencao) kotlinx.coroutines.delay(30_000)
        } while (emManutencao)
    }
    if (emManutencao) {
        Box(Modifier.fillMaxSize().background(LocalCores.current.bgCanvas)) { br.com.jrlemedev.estagram.ui.TelaManutencao() }
        return
    }
    // Primeira abertura: boas-vindas antes de tudo. Depois, só quando a pessoa pede (botão no feed).
    var mostrarBoasVindas by rememberSaveable { mutableStateOf(!boasVindas.jaViu()) }
    if (mostrarBoasVindas) {
        Box(Modifier.fillMaxSize().background(LocalCores.current.bgCanvas)) {
            TelaBoasVindas { boasVindas.marcarVisto(); mostrarBoasVindas = false }
        }
        return
    }
    Box(Modifier.fillMaxSize().background(LocalCores.current.bgCanvas)) {
        when (val e = estado) {
            EstadoSessao.Iniciando -> TelaCarregando()
            is EstadoSessao.SemConexao -> TelaSemConexao(e.tentando, sessao::tentarDeNovo, sessao::sair)
            is EstadoSessao.Deslogado -> TelaEntrar(
                e.erro, e.ocupado, sessao.emailLembrado.orEmpty(), sessao.lembrarAtivo, sessao::entrar, sessao::abrirRecuperacao, e.aviso,
            )
            is EstadoSessao.RecuperarSenha -> TelaRecuperarSenha(e.usuario, e.erro, e.ocupado, e.pedidoEnviado, sessao::redefinirSenha, sessao::pedirLiberacao, sessao::voltarAoLogin)
            is EstadoSessao.PedeMfa -> TelaMfa(e.erro, e.ocupado, sessao::confirmarCodigo, sessao::cancelarMfa)
            is EstadoSessao.Logado -> {
                // Se esta pessoa deixou o aviso ligado, confirma o token do aparelho para a conta que acabou de entrar.
                androidx.compose.runtime.LaunchedEffect(e.perfil.id) { widgets.entrou(); push.sincronizar() }
                // Tema festivo: a área logada soma as exceções da Administração (ao abrir e a cada 6 h com o app aberto; offline vale o último valor guardado).
                val festivos = (LocalContext.current.applicationContext as EstagramApp).festivos
                androidx.compose.runtime.DisposableEffect(e.perfil.id) { festivos.entrou(e.perfil.id); onDispose { festivos.saiu() } }
                androidx.compose.runtime.LaunchedEffect(e.perfil.id) { while (true) { if (festivos.precisaAtualizar()) festivos.atualizar(api); kotlinx.coroutines.delay(15 * 60_000L) } }
                // Chave pelo id: trocar de conta cria um feed novo, sem sobrar post da conta anterior.
                val feed: FeedViewModel = viewModel(key = "feed-${e.perfil.id}", factory = fabrica {
                    FeedViewModel(api, sessao::sair, usuarioId = e.perfil.id, cache = cache, conectado = conectado, acoes = api, eventos = api, aoAtualizar = widgets::appCarregouFeed)
                })
                val modelos = FabricaModelos(
                    post = { postId ->
                        viewModel(key = "post-${e.perfil.id}-$postId", factory = fabrica {
                            PostViewModel(
                                api, postId, e.perfil, { d -> feed.ajustarComentarios(postId, d) }, sessao::sair,
                                processador = ProcessadorImagemAndroid(contexto.applicationContext, PerfilImagem.FIGURINHA),
                            )
                        })
                    },
                    publicar = {
                        viewModel(key = "publicar-${e.perfil.id}", factory = fabrica {
                            PublicarViewModel(api, ProcessadorImagemAndroid(contexto.applicationContext), sessao::sair)
                        })
                    },
                    lista = { origem, n ->
                        viewModel(key = "lista-${e.perfil.id}-$origem-$n", factory = fabrica { ListaPessoasViewModel(api, origem, sessao::sair) })
                    },
                    notificacoes = viewModel(key = "notificacoes-${e.perfil.id}", factory = fabrica { NotificacoesViewModel(api, sessao::sair) }),
                    instants = viewModel(key = "instants-${e.perfil.id}", factory = fabrica {
                        InstantsViewModel(api, api, ProcessadorImagemAndroid(contexto.applicationContext, PerfilImagem.INSTANT), sessao::sair)
                    }),
                    configuracoes = {
                        viewModel(key = "config-${e.perfil.id}", factory = fabrica {
                            ConfiguracoesViewModel(api, ProcessadorImagemAndroid(contexto.applicationContext, PerfilImagem.AVATAR), sessao::perfilAtualizado, sessao::sair)
                        })
                    },
                    perfil = { usuario, n ->
                        viewModel(key = "perfil-${e.perfil.id}-$usuario-$n", factory = fabrica { PerfilViewModel(api, usuario, e.perfil.id, sessao::sair) })
                    },
                    social = api,
                    admin = api,
                    eventos = api,
                    aniversarios = api,
                    festivos = api,
                    conversas = viewModel(key = "conversas-${e.perfil.id}", factory = fabrica { ConversasViewModel(api, sessao::sair) }),
                    conversa = { id -> viewModel(key = "conversa-${e.perfil.id}-$id", factory = fabrica { ConversaViewModel(api, id, sessao::sair) }) },
                )
                androidx.compose.runtime.CompositionLocalProvider(br.com.jrlemedev.estagram.ui.LocalPush provides push) {
                    TelaPrincipal(e.perfil, feed, imagens, modelos, aoSair = sessao::sair, aoVerBoasVindas = { mostrarBoasVindas = true }, conversaInicial = conversaPendente, aoAbrirConversa = aoAbrirConversa, eventoInicial = eventoPendente, aoAbrirEventoInicial = aoAbrirEvento, destinoInicial = destinoPendente, aoAbrirDestino = aoAbrirDestino)
                    // Boletim de novidades pós-deploy (ticket 53): popup único por pessoa e por boletim.
                    br.com.jrlemedev.estagram.ui.PopupBoletim(api, e.perfil.id, aniversarios = api)
                }
            }
        }
    }
}
