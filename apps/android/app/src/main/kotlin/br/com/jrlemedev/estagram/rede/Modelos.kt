package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
internal data class RespostaToken(
    @SerialName("access_token") val acesso: String,
    @SerialName("refresh_token") val renovacao: String,
    @SerialName("expires_in") val expiraEmSegundos: Long,
    val user: UsuarioJson? = null,
)

@Serializable
internal data class UsuarioJson(val id: String, val factors: List<FatorJson>? = null)

@Serializable
internal data class FatorJson(
    val id: String,
    @SerialName("factor_type") val tipo: String,
    val status: String,
)

@Serializable
internal data class AssinaturaJson(val path: String? = null, @SerialName("signedURL") val url: String? = null)

@Serializable
internal data class DesafioJson(val id: String)

@Serializable
data class PerfilApp(
    val id: String,
    val usuario: String,
    val nome: String,
    val papel: String,
    val status: String,
) {
    val ativo get() = status == "ativo"
    val admin get() = papel == "admin"
}

@Serializable
data class ImagemFeed(val path: String, val largura: Int, val altura: Int, val alt: String? = null)

@Serializable
data class PostFeed(
    val id: String,
    val texto: String,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("editado_em") val editadoEm: String? = null,
    @SerialName("autor_id") val autorId: String,
    @SerialName("autor_usuario") val autorUsuario: String,
    @SerialName("autor_nome") val autorNome: String,
    @SerialName("autor_cargo") val autorCargo: String? = null,
    val imagens: List<ImagemFeed> = emptyList(),
    @SerialName("eh_meu") val ehMeu: Boolean = false,
    val curtidas: Int = 0,
    val comentarios: Int = 0,
    @SerialName("eu_curti") val euCurti: Boolean = false,
    /** Reações por tipo (mais usada primeiro) e a minha; vêm de uma consulta à parte (`reacoes_de_posts`). */
    val reacoes: List<ContagemReacao> = emptyList(),
    @SerialName("minha_reacao") val minhaReacao: String? = null,
    /** Enquete do post (vem de uma consulta à parte, `enquetes_dos_posts`); a maioria dos posts não tem. */
    val enquete: EnqueteApp? = null,
    /** Presente quando o post é o anúncio de um evento da empresa: o cartão do evento substitui o texto e o autor não aparece. */
    val evento: EventoNoFeed? = null,
    /** Presente quando o post é o aviso de uma Agenda publicada: cartão simples com o botão para a edição; sem autor nem menu. */
    val agenda: AvisoAgendaNoFeed? = null,
    /** Tema do post (ticket 68): id do catálogo (`EstagramTemasPost`); desconhecido ou ausente = post normal. */
    val tema: String? = null,
    /** Presente quando o post é o cartão de aniversário do dia (ticket 69): post do sistema, sem autor nem menu, só no Geral e no detalhe. */
    val aniversario: CartaoAniversarioNoFeed? = null,
) {
    /** Reações para exibir: enquanto o detalhamento não chegou, as curtidas existentes valem como corações. */
    val resumo: ResumoReacoes
        get() = ResumoReacoes(
            if (reacoes.isEmpty() && curtidas > 0) listOf(ContagemReacao("coracao", curtidas)) else reacoes,
            minhaReacao ?: if (euCurti) "coracao" else null,
        )
}

/** As 6 reações fixas (mesmos códigos dos Instants). O banco guarda o código; a tela mostra o emoji. */
enum class Reacao(val codigo: String, val emoji: String, val rotulo: String) {
    CORACAO("coracao", "❤️", "Coração"),
    RISO("riso", "😂", "Riso"),
    SURPRESA("surpresa", "😮", "Surpresa"),
    TRISTE("triste", "😢", "Tristeza"),
    JOIA("joia", "👍", "Joia"),
    FOGO("fogo", "🔥", "Fogo"),
    ;

    companion object {
        fun de(codigo: String?): Reacao? = entries.firstOrNull { it.codigo == codigo }
    }
}

@Serializable
data class OpcaoEnquete(val id: String, val posicao: Int, val texto: String, /** Nulo enquanto o resultado está escondido (antes de votar). */ val votos: Int? = null)

@Serializable
data class EnqueteApp(
    @SerialName("encerra_em") val encerraEm: String,
    val encerrada: Boolean = false,
    val total: Int = 0,
    @SerialName("meu_voto") val meuVoto: String? = null,
    val opcoes: List<OpcaoEnquete> = emptyList(),
) {
    /** O resultado só aparece depois de votar, ao encerrar ou para o autor: o banco manda os votos nulos nos outros casos. */
    val resultadoVisivel: Boolean get() = opcoes.isNotEmpty() && opcoes.all { it.votos != null }
}

@Serializable
data class ContagemReacao(val codigo: String, val qtd: Int)

/** Reações de um post ou comentário: contagens por tipo e a minha (null = não reagi). */
data class ResumoReacoes(val contagens: List<ContagemReacao> = emptyList(), val minha: String? = null) {
    val total get() = contagens.sumOf { it.qtd }

    /** Troca localmente a minha reação (otimista): tira a antiga, põe a nova, mais usada primeiro. */
    fun trocar(nova: String?): ResumoReacoes {
        val mapa = LinkedHashMap<String, Int>()
        contagens.forEach { mapa[it.codigo] = it.qtd }
        minha?.let { mapa[it] = (mapa[it] ?: 1) - 1 }
        nova?.let { mapa[it] = (mapa[it] ?: 0) + 1 }
        return ResumoReacoes(
            mapa.filterValues { it > 0 }.map { ContagemReacao(it.key, it.value) }.sortedByDescending { it.qtd },
            nova,
        )
    }
}

enum class AbaFeed(val valorApi: String, val rotulo: String) {
    SEGUINDO("seguindo", "Seguindo"),
    GERAL("geral", "Geral"),
}

/** Posição da próxima página (mesma regra do web: criado_em + id do último post). */
data class CursorFeed(val criadoEm: String, val id: String)

data class PaginaFeed(val posts: List<PostFeed>, val proximo: CursorFeed?)

sealed interface ResultadoEntrada {
    data class Pronto(val sessao: br.com.jrlemedev.estagram.sessao.Sessao) : ResultadoEntrada

    /** Conta com 2FA: falta o código. A sessão parcial só vive em memória até o código ser aceito. */
    data class PrecisaMfa(
        val fatorId: String,
        val parcial: br.com.jrlemedev.estagram.sessao.Sessao,
    ) : ResultadoEntrada
}

@Serializable
data class ComentarioApp(
    val id: String,
    val texto: String,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("autor_id") val autorId: String,
    @SerialName("autor_usuario") val autorUsuario: String,
    @SerialName("autor_nome") val autorNome: String,
    @SerialName("eh_meu") val ehMeu: Boolean = false,
    /** Quantas respostas o comentário tem (sempre 0 numa resposta: só há um nível). */
    val respostas: Int = 0,
    val reacoes: List<ContagemReacao> = emptyList(),
    @SerialName("minha_reacao") val minhaReacao: String? = null,
    /** Figurinha do comentário; [figurinhaPath] nulo com [figurinhaId] preenchido = removida pela administração. */
    @SerialName("figurinha_id") val figurinhaId: String? = null,
    @SerialName("figurinha_path") val figurinhaPath: String? = null,
    @SerialName("figurinha_animada") val figurinhaAnimada: Boolean? = null,
    @SerialName("figurinha_som_path") val figurinhaSomPath: String? = null,
    /** Quando o texto foi alterado depois de publicado (nulo = nunca). */
    @SerialName("editado_em") val editadoEm: String? = null,
) {
    val resumo: ResumoReacoes get() = ResumoReacoes(reacoes, minhaReacao)
}

/** Figurinha da biblioteca comum (o arquivo é `<hash>.webp` no balde privado "figurinhas"). */
@Serializable
data class FigurinhaApp(
    val id: String,
    val path: String,
    val animada: Boolean = false,
    val minha: Boolean = false,
    @SerialName("criado_em") val criadoEm: String = "",
    /** Som de até 3 s (toca só ao toque), se a figurinha tiver. */
    @SerialName("som_path") val somPath: String? = null,
)

data class PaginaFigurinhas(val itens: List<FigurinhaApp>, val proximo: CursorFeed?)

data class PaginaComentarios(val comentarios: List<ComentarioApp>, val proximo: CursorFeed?)

enum class MotivoDenuncia(val valorApi: String, val rotulo: String) {
    SPAM("spam", "Spam"),
    ASSEDIO("assedio", "Assédio ou ofensa"),
    IMPROPRIO("conteudo_improprio", "Conteúdo impróprio"),
    DADOS("dados_pessoais", "Dados pessoais expostos"),
    OUTRO("outro", "Outro motivo"),
}

/** Ações sobre posts e comentários. Quem decide permissão, janela de edição e limites é o banco. */
interface FontePosts {
    /** Sugestões de @ para o comentário (o banco valida de verdade ao enviar). */
    suspend fun sugerirMencoes(consulta: String): List<SugestaoMencao> = emptyList()
    suspend fun curtir(postId: String): Int
    suspend fun descurtir(postId: String): Int
    /** Comentário (ou resposta, se [respostaA]) com figurinha; o texto pode ser vazio. */
    suspend fun comentarComFigurinha(id: String, postId: String, texto: String, respostaA: String?, figurinhaId: String) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    /** Biblioteca comum (ou só as minhas), mais novas primeiro. */
    suspend fun listarFigurinhas(minhas: Boolean, cursor: CursorFeed?, tamanho: Int = 30): PaginaFigurinhas = PaginaFigurinhas(emptyList(), null)
    /** Cria (ou reaproveita, se o conteúdo já existe) uma figurinha estática a partir de um WebP já processado e, opcionalmente, um som gravado (m4a/AAC, até 40 KB). */
    suspend fun criarFigurinha(webp: ByteArray, som: ByteArray? = null): FigurinhaApp { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    /** Reage ao post (ou troca a reação); devolve o total de reações do post. */
    suspend fun reagir(postId: String, reacao: Reacao): Int { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun reagirComentario(id: String, reacao: Reacao) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun removerReacaoComentario(id: String) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    /** Reações de posts ou comentários (até 50 ids) por id; falha de rede devolve vazio na tela, não derruba a lista. */
    suspend fun reacoesDePosts(ids: List<String>): Map<String, ResumoReacoes> = emptyMap()
    suspend fun reacoesDeComentarios(ids: List<String>): Map<String, ResumoReacoes> = emptyMap()
    /** Enquetes dos posts (até 50 ids), por id do post; falha de rede devolve vazio na tela, os posts aparecem sem enquete. */
    suspend fun enquetesDosPosts(ids: List<String>): Map<String, EnqueteApp> = emptyMap()
    /** Vota (ou troca o voto, enquanto aberta); devolve a enquete já com o resultado à mostra. */
    suspend fun votarEnquete(postId: String, opcaoId: String): EnqueteApp { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaComentarios
    suspend fun comentar(id: String, postId: String, texto: String)
    /** Responde a um comentário (a resposta vai sempre para o comentário de origem). */
    suspend fun responder(id: String, postId: String, texto: String, respostaA: String) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun respostas(comentarioId: String, cursor: CursorFeed?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaComentarios = PaginaComentarios(emptyList(), null)
    suspend fun removerComentario(id: String)
    /** Só o autor, nos primeiros 30 minutos (o banco decide). */
    suspend fun editarComentario(id: String, texto: String) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun editarPost(id: String, texto: String)
    /** Edita também o tema (ticket 68): [mudarTema] falso não mexe nele; verdadeiro aplica [tema] (nulo = tirar). O banco confere o teto. */
    suspend fun editarPost(id: String, texto: String, tema: String?, mudarTema: Boolean) {
        if (mudarTema) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) else editarPost(id, texto)
    }
    suspend fun removerPost(id: String)
    suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?)
}

/** Imagem já reduzida e sem metadados (WebP), pronta para subir. */
class ImagemPreparada(val bytes: ByteArray, val largura: Int, val altura: Int)

class ImagemParaPublicar(val imagem: ImagemPreparada, val alt: String?)

@Serializable
data class SugestaoMencao(
    val usuario: String,
    val nome: String,
    @SerialName("eu_sigo") val sigo: Boolean = false,
)

/** Publicar um post. O banco decide permissão, limites e valida as menções; o app só sugere. */
interface FontePublicar {
    suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>)
    /** Publica com tema opcional (ticket 68); sem tema é igual a [publicar]. */
    suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>, tema: String?) {
        if (tema != null) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) else publicar(texto, imagens)
    }
    /** Post só de texto (a pergunta) com enquete de 2 a 4 opções e tema opcional; o post e a enquete nascem juntos ou nenhum. */
    suspend fun publicarComEnquete(texto: String, opcoes: List<String>, duracaoMin: Int, tema: String? = null) { throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA) }
    suspend fun sugerirMencoes(consulta: String): List<SugestaoMencao>
}

@Serializable
data class PessoaApp(
    val id: String,
    val usuario: String,
    val nome: String,
    val cargo: String? = null,
    val setor: String? = null,
    @SerialName("nome_ordem") val nomeOrdem: String? = null,
    @SerialName("criado_em") val criadoEm: String? = null,
    @SerialName("eu_sigo") val euSigo: Boolean = false,
    @SerialName("eh_eu") val ehEu: Boolean = false,
)

@Serializable
data class PerfilPublico(
    val id: String,
    val usuario: String,
    val nome: String,
    val bio: String = "",
    val cargo: String? = null,
    val setor: String? = null,
)

/** Perfil + números e se eu sigo. Os números são só para exibir; quem manda é o banco. */
data class PerfilCompleto(val perfil: PerfilPublico, val seguidores: Int, val seguindo: Int, val euSigo: Boolean, val ehEu: Boolean, val meSegue: Boolean = false, val publicacoes: Int = 0)

/** Cursor do diretório (nome, id) ou das listas de seguidores (criado_em, id). */
data class CursorPessoas(val nome: String?, val criadoEm: String?, val id: String)

data class PaginaPessoas(val pessoas: List<PessoaApp>, val proximo: CursorPessoas?)

enum class TipoLista(val valorApi: String) { SEGUIDORES("seguidores"), SEGUINDO("seguindo") }

/** Diretório de pessoas, perfis e seguir. Permissão e limites ficam no banco. */
interface FontePessoas {
    suspend fun buscarPessoas(consulta: String, cursor: CursorPessoas?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaPessoas
    suspend fun listarSeguidores(perfilId: String, tipo: TipoLista, cursor: CursorPessoas?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaPessoas
    suspend fun perfilPorUsuario(usuario: String, meuId: String): PerfilCompleto?
    suspend fun seguir(id: String)
    suspend fun deixarDeSeguir(id: String)
}

@Serializable
data class NotificacaoApp(
    val id: String,
    val tipo: String,
    val qtd: Int = 1,
    @SerialName("criado_em") val criadoEm: String,
    val lida: Boolean = false,
    @SerialName("ator_usuario") val atorUsuario: String? = null,
    @SerialName("ator_nome") val atorNome: String? = null,
    @SerialName("post_id") val postId: String? = null,
    @SerialName("post_trecho") val postTrecho: String? = null,
    @SerialName("comentario_trecho") val comentarioTrecho: String? = null,
    val texto: String? = null,
    @SerialName("evento_id") val eventoId: String? = null,
)

data class PaginaNotificacoes(val itens: List<NotificacaoApp>, val proximo: CursorFeed?)

interface FonteNotificacoes {
    suspend fun listarNotificacoes(cursor: CursorFeed?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaNotificacoes
    suspend fun naoLidas(): Int
    suspend fun marcarTodasLidas()
}

@Serializable
internal data class PerfilId(val id: String)

@Serializable
data class InstantRecebido(
    val id: String,
    @SerialName("autor_usuario") val autorUsuario: String,
    @SerialName("autor_nome") val autorNome: String,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("expira_em") val expiraEm: String,
)

@Serializable
data class InstantEnviado(
    val id: String,
    val legenda: String? = null,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("expira_em") val expiraEm: String,
    val destinatarios: Int = 0,
    val vistos: Int = 0,
    val reacoes: Int = 0,
)

/** Quem recebeu um Instant que eu enviei (só o autor consulta; `visto_em` nulo = ainda não viu). */
@Serializable
data class DestinatarioInstant(
    val usuario: String,
    val nome: String,
    @SerialName("visto_em") val vistoEm: String? = null,
    val reacao: String? = null,
)

/** Resposta de `abrir_instant`: só quem abriu com sucesso (uma vez) recebe o caminho do arquivo. */
@Serializable
data class InstantAberto(
    @SerialName("arquivo_path") val arquivoPath: String,
    val legenda: String? = null,
    @SerialName("autor_usuario") val autorUsuario: String,
    @SerialName("autor_nome") val autorNome: String,
)

/** Instants: foto na hora, visualização única. Quem decide mútuos, limites e "já vi" é o banco. */
interface FonteInstants {
    suspend fun instantsRecebidos(): List<InstantRecebido>
    suspend fun instantsEnviados(): List<InstantEnviado>
    suspend fun abrirInstant(id: String): InstantAberto
    /** Assina (30 s) e baixa a imagem na memória; nada vai para disco nem para cache. */
    suspend fun baixarInstant(arquivoPath: String): ByteArray
    suspend fun reagirInstant(id: String, reacao: String)
    suspend fun enviarInstant(id: String, jpeg: ByteArray, legenda: String?): Int
    suspend fun desfazerInstant(id: String)
    suspend fun silenciarInstants(usuario: String)
    /** Quem recebeu um Instant meu, com o estado de cada um (a permissão é do banco). */
    suspend fun instantDestinatarios(id: String): List<DestinatarioInstant> = emptyList()
}

/** O que o feed precisa da rede. Interface para testar o ViewModel sem servidor. */
interface FonteFeed {
    suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaFeed

    /** Um post pelo id (abrir a partir de uma notificação). Nulo se não existe ou a pessoa não pode ver. */
    suspend fun postPorId(id: String): PostFeed? = null

    /** Posts de uma pessoa (perfil). */
    suspend fun feedDoAutor(autorId: String, cursor: CursorFeed?, tamanho: Int = TAMANHO_PAGINA_FEED): PaginaFeed = PaginaFeed(emptyList(), null)
}

const val TAMANHO_PAGINA_FEED = 20

/** Dados do próprio perfil para a tela de configurações. */
@Serializable
data class PerfilEditavel(
    val id: String,
    val usuario: String,
    val nome: String,
    val bio: String = "",
    val cargo: String? = null,
    val setor: String? = null,
    @SerialName("avatar_path") val avatarPath: String? = null,
)

/** Pessoa cujos Instants eu silenciei. */
@Serializable
data class Silenciado(val usuario: String, val nome: String)

/** Configurações da conta: perfil, foto e silenciados. Regras, limites e permissão ficam no banco. */
interface FonteConfiguracoes {
    suspend fun meuPerfilEditavel(): PerfilEditavel
    suspend fun atualizarPerfil(nome: String, usuario: String, bio: String, cargo: String, setor: String)
    suspend fun definirAvatar(webp: ByteArray)
    suspend fun removerAvatar()
    suspend fun baixarAvatar(caminho: String): ByteArray
    suspend fun silenciados(): List<Silenciado>
    suspend fun desilenciar(usuario: String)
}

/** Quem reagiu a um post ou comentário (a lista que o banco devolve a membros ativos). */
@Serializable
data class PessoaReacao(
    @SerialName("perfil_id") val perfilId: String,
    val usuario: String,
    val nome: String,
    val reacao: String,
    val eu: Boolean = false,
)

enum class TipoTicket(val valorApi: String, val rotulo: String) {
    SUGESTAO("sugestao", "Sugestão"),
    BUG("bug", "Problema");

    companion object { fun de(v: String?) = entries.firstOrNull { it.valorApi == v } }
}

/** Um aviso (sugestão ou problema) que a própria pessoa enviou, com a situação e a resposta da administração. */
@Serializable
data class MeuTicket(
    val id: String,
    val tipo: String,
    val titulo: String,
    val status: String,
    @SerialName("nota_admin") val notaAdmin: String? = null,
    @SerialName("criado_em") val criadoEm: String,
)

/** Sugestões e problemas, quem reagiu e presença online. Permissão, limites e estado são decididos no banco. */
interface FonteSocial {
    suspend fun quemReagiu(tipo: String, id: String): List<PessoaReacao>
    suspend fun abrirTicket(tipo: TipoTicket, titulo: String, descricao: String, pagina: String?)
    suspend fun meusTickets(): List<MeuTicket>
    suspend fun registrarPresenca()
    /** Dos ids pedidos (até 100), quais estão online agora. */
    suspend fun presencasOnline(ids: List<String>): Set<String>
    suspend fun minhaConfigPresenca(): Boolean
    suspend fun definirMostrarPresenca(mostrar: Boolean)
}
