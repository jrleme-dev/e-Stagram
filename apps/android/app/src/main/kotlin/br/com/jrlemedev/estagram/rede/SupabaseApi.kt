package br.com.jrlemedev.estagram.rede

import br.com.jrlemedev.estagram.design.EstagramTemasPost
import br.com.jrlemedev.estagram.sessao.Validacao
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import br.com.jrlemedev.estagram.admin.ValidacaoAdmin
import br.com.jrlemedev.estagram.sessao.ArmazemSessao
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException

/**
 * Cliente mínimo da API do Supabase (Auth e PostgREST). O app só envia a chave publicável e o token
 * da pessoa: quem decide permissão, limite e contador é o banco (RLS e funções), nunca este código.
 */
class SupabaseApi(
    baseUrl: String,
    private val chavePublicavel: String,
    private val http: OkHttpClient,
    private val armazem: ArmazemSessao,
    private val agoraS: () -> Long = { System.currentTimeMillis() / 1000 },
    permitirHttpEmTeste: Boolean = false,
) : FonteFeed, FontePosts, FontePublicar, FontePessoas, FonteNotificacoes, FonteInstants, FonteConfiguracoes, FonteSocial, FonteAdmin, FonteMensagens, FonteEventos, br.com.jrlemedev.estagram.festivos.FonteFestivos, br.com.jrlemedev.estagram.boletim.FonteBoletim, br.com.jrlemedev.estagram.aniversarios.FonteAniversarios {
    private val base: HttpUrl = baseUrl.toHttpUrl().also {
        require(it.isHttps || permitirHttpEmTeste) { "A URL do Supabase precisa ser https." }
    }
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }
    private val tipoJson = "application/json; charset=utf-8".toMediaType()
    private val trava = Mutex()

    @Volatile private var atual: Sessao? = armazem.ler()

    val sessaoAtual: Sessao? get() = atual

    // --- Entrada ---

    suspend fun entrar(email: String, senha: String): ResultadoEntrada {
        val corpo = buildJsonObject { put("email", email); put("password", senha) }
        val resp = executar(
            requisicao("auth/v1/token", "grant_type" to "password").post(corpo.toString().toRequestBody(tipoJson)).build(),
        ) { codigo ->
            when (codigo) {
                400, 401, 403, 422 -> ErroApi.Tipo.CREDENCIAIS
                else -> null
            }
        }
        val token = decodificar(RespostaToken.serializer(), resp)
        val sessao = token.paraSessao()
        // Só fator TOTP já verificado conta: fator não confirmado não protege a conta.
        val fator = token.user?.factors?.firstOrNull { it.tipo == "totp" && it.status == "verified" }
        return if (fator != null) ResultadoEntrada.PrecisaMfa(fator.id, sessao) else ResultadoEntrada.Pronto(sessao)
    }

    /**
     * Entrada pelo @usuário: o banco confere a senha e só então devolve o e-mail da própria conta (nulo para usuário inexistente,
     * senha errada ou bloqueio temporário: tudo igual, sem enumeração). A entrada em si segue pelo caminho normal do Auth.
     */
    suspend fun emailDoLogin(usuario: String, senha: String): String? {
        val corpo = buildJsonObject { put("p_usuario", usuario); put("p_senha", senha) }
        val resp = executar(requisicao("rest/v1/rpc/email_do_login").post(corpo.toString().toRequestBody(tipoJson)).build()) { null }
        val valor = try { json.parseToJsonElement(resp).jsonPrimitive.contentOrNull } catch (_: Exception) { null }
        return valor?.takeIf { Validacao.email(it) }
    }

    /**
     * Troca de senha com o código de 6 dígitos que o administrador liberou (sem e-mail). A Edge Function confere o código
     * no banco (uso único, 30 min, 5 tentativas) e grava a senha. Código errado, vencido ou usuário inexistente dão o mesmo
     * erro (CODIGO_INVALIDO). Nada fica salvo no app.
     */
    suspend fun redefinirSenhaComCodigo(usuario: String, codigo: String, senha: String) {
        val corpo = buildJsonObject { put("usuario", usuario); put("codigo", codigo); put("senha", senha) }
        executar(requisicao("functions/v1/redefinir-senha").post(corpo.toString().toRequestBody(tipoJson)).build()) {
            when (it) {
                400 -> ErroApi.Tipo.CODIGO_INVALIDO
                422 -> ErroApi.Tipo.SERVIDOR // o código da falha ("senha_fraca") vem em ErroApi.codigo
                429 -> ErroApi.Tipo.LIMITE
                else -> null
            }
        }
    }

    /** Confirma o código de 6 dígitos do aplicativo e devolve a sessão de nível 2 (aal2). */
    suspend fun verificarMfa(fatorId: String, codigo: String, parcial: Sessao): Sessao {
        require(UUID.matches(fatorId)) { "fator inválido" }
        val desafio = decodificar(
            DesafioJson.serializer(),
            executar(
                requisicao("auth/v1/factors/$fatorId/challenge").bearer(parcial.acesso)
                    .post("{}".toRequestBody(tipoJson)).build(),
            ) { if (it == 429) ErroApi.Tipo.LIMITE else null },
        )
        val corpo = buildJsonObject { put("challenge_id", desafio.id); put("code", codigo) }
        val resp = executar(
            requisicao("auth/v1/factors/$fatorId/verify").bearer(parcial.acesso)
                .post(corpo.toString().toRequestBody(tipoJson)).build(),
        ) {
            when (it) {
                400, 401, 422 -> ErroApi.Tipo.CODIGO_INVALIDO
                429 -> ErroApi.Tipo.LIMITE
                else -> null
            }
        }
        return decodificar(RespostaToken.serializer(), resp).paraSessao(usuarioId = parcial.usuarioId)
    }

    fun guardar(sessao: Sessao) {
        armazem.gravar(sessao)
        atual = sessao
    }

    /** Encerra só esta sessão (as de outros aparelhos continuam). Sempre limpa o aparelho, mesmo sem rede. */
    suspend fun sair() {
        val s = atual
        armazem.limpar()
        atual = null
        if (s == null) return
        try {
            executar(requisicao("auth/v1/logout", "scope" to "local").bearer(s.acesso).post("{}".toRequestBody(tipoJson)).build()) { null }
        } catch (_: ErroApi) {
            // Sem rede ou token já inválido: o aparelho já foi limpo; o token expira sozinho.
        }
    }

    // --- Dados ---

    suspend fun perfil(): PerfilApp {
        val s = sessaoValida()
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id,usuario,nome,papel,status", "id" to "eq.${s.usuarioId}")
                .bearer(acesso).get().build()
        }
        return decodificar(ListSerializer(PerfilApp.serializer()), linhas).firstOrNull() ?: throw ErroApi(ErroApi.Tipo.SEM_PERMISSAO)
    }

    override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int): PaginaFeed = paginaDeFeed("p_aba" to aba.valorApi, null, cursor, tamanho)

    override suspend fun feedDoAutor(autorId: String, cursor: CursorFeed?, tamanho: Int): PaginaFeed =
        paginaDeFeed("p_aba" to "perfil", idValido(autorId), cursor, tamanho)

    override suspend fun postPorId(id: String): PostFeed? =
        paginaDeFeed("p_aba" to "detalhe", null, null, 1, idValido(id)).posts.firstOrNull { it.id.equals(id, ignoreCase = true) }

    private suspend fun paginaDeFeed(aba: Pair<String, String>, autor: String?, cursor: CursorFeed?, tamanho: Int, postId: String? = null): PaginaFeed {
        val corpo: JsonObject = buildJsonObject {
            put(aba.first, aba.second)
            if (autor != null) put("p_autor", autor)
            if (postId != null) put("p_post_id", postId)
            if (cursor != null) {
                put("p_cursor_em", JsonPrimitive(cursor.criadoEm))
                put("p_cursor_id", JsonPrimitive(cursor.id))
            }
            put("p_limite", tamanho + 1) // uma a mais, para saber se há próxima página sem contar o total
        }
        val bruto = autenticado { acesso ->
            requisicao("rest/v1/rpc/feed_posts").bearer(acesso).post(corpo.toString().toRequestBody(tipoJson)).build()
        }
        val linhas = decodificar(ListSerializer(PostFeed.serializer()), bruto)
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        val proximo = if (linhas.size > tamanho && ultimo != null) CursorFeed(ultimo.criadoEm, ultimo.id) else null
        return PaginaFeed(pagina, proximo)
    }

    // --- Sugestões e problemas, quem reagiu e presença ---

    override suspend fun quemReagiu(tipo: String, id: String): List<PessoaReacao> {
        require(tipo == "post" || tipo == "comentario")
        val corpo = buildJsonObject { put("p_tipo", tipo); put("p_id", idValido(id)); put("p_limite", 100) }
        return decodificar(ListSerializer(PessoaReacao.serializer()), rpc("quem_reagiu", corpo))
            .filter { UUID.matches(it.perfilId) && Reacao.de(it.reacao) != null }
    }

    override suspend fun abrirTicket(tipo: TipoTicket, titulo: String, descricao: String, pagina: String?) {
        val corpo = buildJsonObject {
            put("p_tipo", tipo.valorApi); put("p_titulo", titulo); put("p_descricao", descricao)
            // Só um caminho interno simples (o banco confere de novo); qualquer outra coisa nem sai do aparelho.
            pagina?.takeIf { CAMINHO_PAGINA.matches(it) }?.let { put("p_pagina", it) }
        }
        rpc("abrir_ticket", corpo)
    }

    override suspend fun meusTickets(): List<MeuTicket> =
        decodificar(ListSerializer(MeuTicket.serializer()), rpc("meus_tickets", buildJsonObject { put("p_limite", 50) }))

    override suspend fun registrarPresenca() { rpc("registrar_presenca", buildJsonObject { }) }

    override suspend fun presencasOnline(ids: List<String>): Set<String> {
        val validos = ids.filter { UUID.matches(it) }.distinct().take(100)
        if (validos.isEmpty()) return emptySet()
        val corpo = buildJsonObject { put("p_ids", kotlinx.serialization.json.JsonArray(validos.map { JsonPrimitive(it) })) }
        return decodificar(ListSerializer(kotlinx.serialization.serializer<String>()), rpc("presencas_online", corpo))
            .filter { UUID.matches(it) }.map { it.lowercase() }.toSet()
    }

    override suspend fun minhaConfigPresenca(): Boolean = rpc("minha_config_presenca", buildJsonObject { }).trim() != "false"

    override suspend fun definirMostrarPresenca(mostrar: Boolean) {
        rpc("definir_mostrar_presenca", buildJsonObject { put("p_mostrar", mostrar) })
    }

    // --- Pedido de troca de senha (anônimo) ---

    /**
     * Avisa o administrador. A resposta é sempre a mesma: nada aqui revela se o @usuário existe. Erros de rede aparecem;
     * o resto (inclusive limite do servidor) é tratado como "pedido enviado" para não virar canal de enumeração.
     */
    suspend fun pedirLiberacaoSenha(usuario: String) {
        val corpo = buildJsonObject { put("p_usuario", usuario) }
        try {
            executar(requisicao("rest/v1/rpc/solicitar_troca_senha").post(corpo.toString().toRequestBody(tipoJson)).build()) { null }
        } catch (e: ErroApi) {
            if (e.tipo == ErroApi.Tipo.SEM_REDE) throw e
        }
    }

    // --- Administração (funções admin_*: exigem administrador com 2FA; o banco decide) ---

    private fun idAdmin(id: String): String { require(UUID.matches(id)); return id }
    private fun motivoAdmin(m: String): String { require(ValidacaoAdmin.motivoOk(m)); return m.trim() }

    @Serializable private data class TokenConvite(val token: String)

    private fun tokenDoConvite(bruto: String): String {
        val t = decodificar(TokenConvite.serializer(), bruto).token
        if (!TOKEN_CONVITE.matches(t)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return t
    }

    override suspend fun pedidosSenha(): List<PedidoSenhaApp> =
        decodificar(ListSerializer(PedidoSenhaApp.serializer()), rpc("admin_pedidos_senha", buildJsonObject { }))
            .filter { UUID.matches(it.perfilId) && USUARIO.matches(it.usuario) }

    override suspend fun listarMembros(busca: String, cursor: Pair<String, String>?): List<MembroAdminApp> {
        val corpo = buildJsonObject {
            put("p_q", busca.trim().take(40))
            if (cursor != null && UUID.matches(cursor.second)) { put("p_cursor_nome", cursor.first.take(120)); put("p_cursor_id", cursor.second) }
            put("p_limite", 20)
        }
        return decodificar(ListSerializer(MembroAdminApp.serializer()), rpc("admin_listar_membros", corpo)).filter { UUID.matches(it.id) }
    }

    override suspend fun moderarMembro(acao: AcaoMembroAdmin, perfilId: String, motivo: String) {
        rpc(acao.rpc, buildJsonObject { put("p_perfil", idAdmin(perfilId)); put("p_motivo", motivoAdmin(motivo)) })
    }

    override suspend fun liberarTrocaSenha(perfilId: String, motivo: String): String {
        val bruto = rpc("admin_liberar_troca_senha", buildJsonObject { put("p_perfil", idAdmin(perfilId)); put("p_motivo", motivoAdmin(motivo)) })
        val codigo = (json.parseToJsonElement(bruto) as? JsonPrimitive)?.content
        if (codigo == null || !CODIGO_6.matches(codigo)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return codigo
    }

    override suspend fun listarDenuncias(status: String): List<DenunciaAdminApp> {
        require(status == "aberta" || status == "procedente" || status == "improcedente")
        return decodificar(ListSerializer(DenunciaAdminApp.serializer()), rpc("admin_listar_denuncias", buildJsonObject { put("p_status", status); put("p_limite", 30) }))
            .filter { UUID.matches(it.id) }
    }

    override suspend fun resolverDenuncia(id: String, procedente: Boolean, acao: String, motivo: String) {
        require(acao in setOf("nenhuma", "remover_conteudo", "suspender_autor"))
        rpc("admin_resolver_denuncia", buildJsonObject {
            put("p_id", idAdmin(id)); put("p_procedente", procedente)
            put("p_acao", if (procedente) acao else "nenhuma"); put("p_motivo", motivoAdmin(motivo))
        })
    }

    override suspend fun lerRecorteMensagem(denunciaId: String): RecorteMensagemApp {
        val r = decodificar(RecorteMensagemApp.serializer(), rpc("admin_ver_recorte_mensagem", buildJsonObject { put("p_denuncia", idAdmin(denunciaId)) }))
        // Texto do banco vira só texto na tela; aqui se limita o tamanho e a quantidade.
        return r.copy(mensagens = r.mensagens.take(20).map { it.copy(autor = it.autor.take(40), texto = it.texto?.take(1000)) })
    }

    override suspend fun listarConvites(): List<ConviteAdminApp> =
        decodificar(ListSerializer(ConviteAdminApp.serializer()), rpc("listar_convites", buildJsonObject { })).filter { UUID.matches(it.id) }

    override suspend fun criarConvite(email: String?, cargo: String?, setor: String?, usuarioReservado: String?): String {
        // Sem e-mail = convite por link (a pessoa informa o próprio e-mail ao se cadastrar).
        val emailLimpo = email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
        require(emailLimpo == null || ValidacaoAdmin.emailOk(emailLimpo))
        require(usuarioReservado == null || USUARIO.matches(usuarioReservado))
        return tokenDoConvite(rpc("criar_convite", buildJsonObject {
            emailLimpo?.let { put("p_email", it) }
            cargo?.takeIf { it.isNotBlank() }?.let { put("p_cargo", it.trim().take(60)) }
            setor?.takeIf { it.isNotBlank() }?.let { put("p_setor", it.trim().take(60)) }
            usuarioReservado?.let { put("p_usuario_reservado", it) }
        }))
    }

    override suspend fun reemitirConvite(id: String): String = tokenDoConvite(rpc("reemitir_convite", buildJsonObject { put("p_id", idAdmin(id)) }))

    override suspend fun revogarConvite(id: String) { rpc("revogar_convite", buildJsonObject { put("p_id", idAdmin(id)) }) }

    override suspend fun listarTickets(status: String?): List<TicketAdminApp> {
        require(status == null || status in STATUS_TICKET)
        return decodificar(ListSerializer(TicketAdminApp.serializer()), rpc("admin_listar_tickets", buildJsonObject {
            status?.let { put("p_status", it) }; put("p_limite", 50)
        })).filter { UUID.matches(it.id) }
    }

    override suspend fun atualizarTicket(id: String, status: String, nota: String?) {
        require(status in STATUS_TICKET)
        rpc("admin_atualizar_ticket", buildJsonObject {
            put("p_id", idAdmin(id)); put("p_status", status)
            nota?.trim()?.takeIf { it.isNotEmpty() }?.let { put("p_nota", it.take(500)) }
        })
    }

    @Serializable private data class LinhaPerfilUsuario(val id: String, val usuario: String)

    override suspend fun auditoria(antesDoId: Long?): List<RegistroAuditoriaApp> {
        val consulta = buildList {
            add("select" to "id,ator,acao,alvo_tipo,alvo_id,motivo,criado_em"); add("order" to "id.desc"); add("limit" to "50")
            if (antesDoId != null) add("id" to "lt.$antesDoId")
        }
        val bruto = autenticado { acesso -> requisicao("rest/v1/log_auditoria", *consulta.toTypedArray()).bearer(acesso).get().build() }
        val registros = decodificar(ListSerializer(RegistroAuditoriaApp.serializer()), bruto)
        val atores = registros.mapNotNull { it.ator }.filter { UUID.matches(it) }.distinct()
        val nomes = if (atores.isEmpty()) emptyMap() else {
            val perfis = autenticado { acesso ->
                requisicao("rest/v1/perfil", "select" to "id,usuario", "id" to "in.(${atores.joinToString(",")})").bearer(acesso).get().build()
            }
            decodificar(ListSerializer(LinhaPerfilUsuario.serializer()), perfis).filter { USUARIO.matches(it.usuario) }.associate { it.id.lowercase() to it.usuario }
        }
        return registros.map { it.copy(atorUsuario = it.ator?.lowercase()?.let(nomes::get)) }
    }

    override suspend fun estadoManutencao(): ManutencaoApp =
        decodificar(ListSerializer(ManutencaoApp.serializer()), rpc("admin_estado_manutencao", buildJsonObject { })).firstOrNull()
            ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)

    override suspend fun definirManutencao(ativa: Boolean, motivo: String) {
        rpc("admin_definir_manutencao", buildJsonObject { put("p_ativa", ativa); put("p_motivo", motivoAdmin(motivo)) })
    }

    // --- Ações sobre posts e comentários (funções do banco) ---

    private suspend fun rpc(nome: String, corpo: JsonObject): String {
        require(NOME_RPC.matches(nome))
        return autenticado { acesso ->
            requisicao("rest/v1/rpc/$nome").bearer(acesso).post(corpo.toString().toRequestBody(tipoJson)).build()
        }
    }

    override suspend fun curtir(postId: String): Int = contagem(rpc("curtir", buildJsonObject { put("p_post", idValido(postId)) }))

    override suspend fun descurtir(postId: String): Int = contagem(rpc("descurtir", buildJsonObject { put("p_post", idValido(postId)) }))

    override suspend fun reagir(postId: String, reacao: Reacao): Int =
        contagem(rpc("reagir_post", buildJsonObject { put("p_post", idValido(postId)); put("p_reacao", reacao.codigo) }))

    override suspend fun reagirComentario(id: String, reacao: Reacao) {
        rpc("reagir_comentario", buildJsonObject { put("p_id", idValido(id)); put("p_reacao", reacao.codigo) })
    }

    override suspend fun removerReacaoComentario(id: String) {
        rpc("remover_reacao_comentario", buildJsonObject { put("p_id", idValido(id)) })
    }

    override suspend fun reacoesDePosts(ids: List<String>): Map<String, ResumoReacoes> = reacoesDe("reacoes_de_posts", ids)

    override suspend fun reacoesDeComentarios(ids: List<String>): Map<String, ResumoReacoes> = reacoesDe("reacoes_de_comentarios", ids)

    @Serializable
    private data class LinhaReacao(@SerialName("alvo_id") val alvoId: String, val reacao: String, val qtd: Int, val minha: Boolean = false)

    private suspend fun reacoesDe(funcao: String, ids: List<String>): Map<String, ResumoReacoes> {
        val validos = ids.filter { UUID.matches(it) }.distinct().take(50)
        if (validos.isEmpty()) return emptyMap()
        val corpo = buildJsonObject { put("p_ids", kotlinx.serialization.json.JsonArray(validos.map { JsonPrimitive(it) })) }
        val linhas = decodificar(ListSerializer(LinhaReacao.serializer()), rpc(funcao, corpo))
        return linhas.filter { Reacao.de(it.reacao) != null && it.qtd > 0 }.groupBy { it.alvoId.lowercase() }.mapValues { (_, l) ->
            ResumoReacoes(l.sortedByDescending { it.qtd }.map { ContagemReacao(it.reacao, it.qtd) }, l.firstOrNull { it.minha }?.reacao)
        }
    }

    @Serializable
    private data class LinhaEnquete(@SerialName("post_id") val postId: String, val enquete: EnqueteApp)

    /** Só aceita enquete bem formada: 2 a 4 opções com id válido, texto curto e votos não negativos. */
    private fun enqueteValida(e: EnqueteApp): Boolean =
        e.opcoes.size in 2..4 && e.total >= 0 && (e.meuVoto == null || UUID.matches(e.meuVoto)) &&
            e.opcoes.all { UUID.matches(it.id) && it.texto.length in 1..80 && (it.votos ?: 0) >= 0 } &&
            runCatching { java.time.OffsetDateTime.parse(e.encerraEm) }.isSuccess

    override suspend fun enquetesDosPosts(ids: List<String>): Map<String, EnqueteApp> {
        val validos = ids.filter { UUID.matches(it) }.distinct().take(50)
        if (validos.isEmpty()) return emptyMap()
        val corpo = buildJsonObject { put("p_ids", kotlinx.serialization.json.JsonArray(validos.map { JsonPrimitive(it) })) }
        return decodificar(ListSerializer(LinhaEnquete.serializer()), rpc("enquetes_dos_posts", corpo))
            .filter { UUID.matches(it.postId) && enqueteValida(it.enquete) }.associate { it.postId.lowercase() to it.enquete }
    }

    override suspend fun votarEnquete(postId: String, opcaoId: String): EnqueteApp {
        val corpo = buildJsonObject { put("p_post", idValido(postId)); put("p_opcao", idValido(opcaoId)) }
        val e = decodificar(EnqueteApp.serializer(), rpc("votar_enquete", corpo))
        if (!enqueteValida(e)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return e
    }

    override suspend fun publicarComEnquete(texto: String, opcoes: List<String>, duracaoMin: Int, tema: String?) {
        require(opcoes.size in 2..4 && duracaoMin in DURACOES_ENQUETE_MIN)
        require(tema == null || EstagramTemasPost.porId(tema) != null)
        val corpo = buildJsonObject {
            put("p_id", java.util.UUID.randomUUID().toString()); put("p_texto", texto)
            put("p_opcoes", kotlinx.serialization.json.JsonArray(opcoes.map { JsonPrimitive(it) })); put("p_duracao_min", duracaoMin)
            if (tema != null) put("p_tema", tema)
        }
        rpc("publicar_post_com_enquete", corpo)
    }

    private fun contagem(bruto: String): Int = bruto.trim().toIntOrNull()?.takeIf { it >= 0 } ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)

    private fun idValido(id: String): String {
        if (!UUID.matches(id)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return id
    }

    override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int): PaginaComentarios {
        val corpo = buildJsonObject {
            put("p_post_id", idValido(postId))
            if (cursor != null) {
                put("p_cursor_em", JsonPrimitive(cursor.criadoEm))
                put("p_cursor_id", JsonPrimitive(cursor.id))
            }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(ComentarioApp.serializer()), rpc("listar_comentarios", corpo))
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaComentarios(pagina, if (linhas.size > tamanho && ultimo != null) CursorFeed(ultimo.criadoEm, ultimo.id) else null)
    }

    override suspend fun comentar(id: String, postId: String, texto: String) {
        rpc("comentar", buildJsonObject { put("p_id", idValido(id)); put("p_post_id", idValido(postId)); put("p_texto", texto) })
    }

    override suspend fun responder(id: String, postId: String, texto: String, respostaA: String) {
        rpc("comentar", buildJsonObject {
            put("p_id", idValido(id)); put("p_post_id", idValido(postId)); put("p_texto", texto); put("p_resposta_a", idValido(respostaA))
        })
    }

    override suspend fun comentarComFigurinha(id: String, postId: String, texto: String, respostaA: String?, figurinhaId: String) {
        rpc("comentar", buildJsonObject {
            put("p_id", idValido(id)); put("p_post_id", idValido(postId)); put("p_texto", texto); put("p_figurinha_id", idValido(figurinhaId))
            if (respostaA != null) put("p_resposta_a", idValido(respostaA))
        })
    }

    override suspend fun listarFigurinhas(minhas: Boolean, cursor: CursorFeed?, tamanho: Int): PaginaFigurinhas {
        val corpo = buildJsonObject {
            put("p_minhas", minhas)
            if (cursor != null) { put("p_cursor_em", JsonPrimitive(cursor.criadoEm)); put("p_cursor_id", JsonPrimitive(cursor.id)) }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(FigurinhaApp.serializer()), rpc("listar_figurinhas", corpo))
            .filter { UUID.matches(it.id) && CAMINHO_FIGURINHA.matches(it.path) && (it.somPath == null || CAMINHO_FIGURINHA.matches(it.somPath)) }
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaFigurinhas(pagina, if (linhas.size > tamanho && ultimo != null) CursorFeed(ultimo.criadoEm, ultimo.id) else null)
    }

    /**
     * O nome do arquivo é o SHA-256 do próprio conteúdo (calculado aqui). Se a figurinha já existe na biblioteca comum,
     * nada é enviado; senão sobe o arquivo (se outra pessoa subiu o mesmo um instante antes, o erro de duplicado é ignorado)
     * e o banco confere o objeto (tamanho, balde) antes de registrar.
     */
    override suspend fun criarFigurinha(webp: ByteArray, som: ByteArray?): FigurinhaApp {
        require(webp.size in 1..TAMANHO_MAX_FIGURINHA_ESTATICA)
        require(som == null || som.size in 16..TAMANHO_MAX_SOM)
        val hash = sha256(webp)
        val somHash = som?.let { sha256(it) }
        val caminho = "$hash.webp"
        val caminhoSom = somHash?.let { "som/$it.m4a" }
        var id = rpc("figurinha_por_hash", buildJsonObject { put("p_hash", hash); if (somHash != null) put("p_som_hash", somHash) })
            .trim().trim('"').takeIf { UUID.matches(it) }
        if (id == null) {
            enviarParaFigurinhas(caminho, webp, "image/webp")
            if (som != null && caminhoSom != null) enviarParaFigurinhas(caminhoSom, som, "audio/mp4")
            id = rpc("registrar_figurinha", buildJsonObject {
                put("p_hash", hash); put("p_animada", false)
                if (somHash != null) { put("p_som_hash", somHash); put("p_som_ext", "m4a") }
            }).trim().trim('"')
            if (!UUID.matches(id)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        }
        return FigurinhaApp(id, caminho, animada = false, minha = true, somPath = caminhoSom)
    }

    private fun sha256(b: ByteArray) = java.security.MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }

    /** Envia um arquivo ao balde "figurinhas". Duplicado (outra pessoa subiu o mesmo antes) não é erro: o conteúdo é o mesmo. */
    private suspend fun enviarParaFigurinhas(caminho: String, dados: ByteArray, tipo: String) {
        try {
            autenticado { acesso ->
                requisicao("storage/v1/object/figurinhas/$caminho").bearer(acesso).header("x-upsert", "false")
                    .post(dados.toRequestBody(tipo.toMediaType())).build()
            }
        } catch (e: ErroApi) {
            if (e.tipo == ErroApi.Tipo.SEM_REDE || e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) throw e
        }
    }

    /** URL assinada (curta) de uma figurinha; só aceita o formato `<hash>.webp` e só devolve URL do próprio balde. */
    suspend fun baixarFigurinha(caminho: String): ByteArray {
        if (!CAMINHO_FIGURINHA.matches(caminho)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val bruto = autenticado { acesso ->
            requisicao("storage/v1/object/sign/figurinhas/$caminho").bearer(acesso)
                .post(buildJsonObject { put("expiresIn", 60) }.toString().toRequestBody(tipoJson)).build()
        }
        val relativo = decodificar(AssinaturaJson.serializer(), bruto).url ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        if (!relativo.startsWith("/object/sign/figurinhas/")) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return baixarImagem(base.newBuilder().addPathSegments("storage/v1").build().toString().trimEnd('/') + relativo)
    }

    override suspend fun respostas(comentarioId: String, cursor: CursorFeed?, tamanho: Int): PaginaComentarios {
        val corpo = buildJsonObject {
            put("p_comentario_id", idValido(comentarioId))
            if (cursor != null) {
                put("p_cursor_em", JsonPrimitive(cursor.criadoEm))
                put("p_cursor_id", JsonPrimitive(cursor.id))
            }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(ComentarioApp.serializer()), rpc("listar_respostas", corpo))
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaComentarios(pagina, if (linhas.size > tamanho && ultimo != null) CursorFeed(ultimo.criadoEm, ultimo.id) else null)
    }

    override suspend fun removerComentario(id: String) {
        rpc("remover_comentario", buildJsonObject { put("p_id", idValido(id)) })
    }

    override suspend fun editarComentario(id: String, texto: String) {
        rpc("editar_comentario", buildJsonObject { put("p_id", idValido(id)); put("p_texto", texto) })
    }

    override suspend fun editarPost(id: String, texto: String) = editarPost(id, texto, null, false)

    override suspend fun editarPost(id: String, texto: String, tema: String?, mudarTema: Boolean) {
        require(tema == null || EstagramTemasPost.porId(tema) != null)
        rpc("editar_post", buildJsonObject {
            put("p_id", idValido(id)); put("p_texto", texto)
            if (mudarTema) { put("p_mudar_tema", true); if (tema != null) put("p_tema", tema) }
        })
    }

    override suspend fun removerPost(id: String) {
        rpc("remover_post", buildJsonObject { put("p_id", idValido(id)) })
    }

    override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) {
        require(tipo == "post" || tipo == "comentario" || tipo == "instant")
        rpc("denunciar", buildJsonObject {
            put("p_tipo", tipo); put("p_alvo", idValido(alvo)); put("p_motivo", motivo.valorApi)
            if (!detalhe.isNullOrBlank()) put("p_detalhe", detalhe)
        })
    }


    // --- Mensagens diretas e bloqueio ---

    private fun idMensagem(id: Long): Long { require(id > 0); return id }

    override suspend fun conversas(): List<ConversaApp> =
        decodificar(ListSerializer(ConversaApp.serializer()), rpc("listar_conversas", buildJsonObject { put("p_limite", 50) }))
            .filter { UUID.matches(it.id) }

    override suspend fun estadoConversa(conversa: String): EstadoConversaApp {
        val linhas = decodificar(ListSerializer(EstadoConversaApp.serializer()), rpc("estado_conversa", buildJsonObject { put("p_conversa", idValido(conversa)) }))
        return linhas.firstOrNull() ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
    }

    override suspend fun mensagens(conversa: String, antes: Long?, depois: Long?, desde: String?, limite: Int): List<MensagemApp> {
        require(desde == null || TEMPO_ISO.matches(desde))
        val corpo = buildJsonObject {
            put("p_conversa", idValido(conversa))
            if (antes != null) put("p_antes", idMensagem(antes))
            if (depois != null) put("p_depois", depois.coerceAtLeast(0))
            if (desde != null) put("p_desde", desde)
            put("p_limite", limite.coerceIn(1, 100))
        }
        return decodificar(ListSerializer(MensagemApp.serializer()), rpc("listar_mensagens", corpo))
    }

    override suspend fun iniciarConversa(perfilId: String): String {
        val bruto = rpc("iniciar_conversa", buildJsonObject { put("p_perfil", idValido(perfilId)) })
        val id = (json.parseToJsonElement(bruto) as? JsonPrimitive)?.content
        if (id == null || !UUID.matches(id)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return id
    }

    override suspend fun contatosMutuos(busca: String?): List<ContatoApp> {
        val termo = busca?.trim()?.take(80).orEmpty()
        val corpo = buildJsonObject {
            if (termo.isNotEmpty()) put("p_busca", termo)
            put("p_limite", 50)
        }
        return decodificar(ListSerializer(ContatoApp.serializer()), rpc("listar_contatos_mutuos", corpo)).filter { UUID.matches(it.id) }
    }

    override suspend fun enviarMensagem(conversa: String, idCliente: String, texto: String, respostaA: Long?): Long {
        val corpo = buildJsonObject {
            put("p_conversa", idValido(conversa)); put("p_id_cliente", idValido(idCliente)); put("p_texto", texto)
            if (respostaA != null) put("p_resposta_a", idMensagem(respostaA))
        }
        return rpc("enviar_mensagem", corpo).trim().toLongOrNull()?.takeIf { it > 0 } ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
    }

    override suspend fun marcarLida(conversa: String, ate: Long) {
        rpc("marcar_lida", buildJsonObject { put("p_conversa", idValido(conversa)); put("p_ate", ate.coerceAtLeast(0)) })
    }

    override suspend fun mensagensNaoLidas(): Int = contagem(rpc("mensagens_nao_lidas", buildJsonObject { }))

    override suspend fun editarMensagem(id: Long, texto: String) {
        rpc("editar_mensagem", buildJsonObject { put("p_id", idMensagem(id)); put("p_texto", texto) })
    }

    override suspend fun apagarMensagem(id: Long) { rpc("apagar_mensagem", buildJsonObject { put("p_id", idMensagem(id)) }) }

    override suspend fun ocultarConversa(conversa: String) { rpc("ocultar_conversa", buildJsonObject { put("p_conversa", idValido(conversa)) }) }

    override suspend fun silenciarConversa(conversa: String, silenciar: Boolean) {
        rpc("silenciar_conversa", buildJsonObject { put("p_conversa", idValido(conversa)); put("p_silenciar", silenciar) })
    }

    override suspend fun bloquear(perfilId: String) { rpc("bloquear", buildJsonObject { put("p_id", idValido(perfilId)) }) }

    override suspend fun desbloquear(perfilId: String) { rpc("desbloquear", buildJsonObject { put("p_id", idValido(perfilId)) }) }

    override suspend fun bloqueados(): List<BloqueadoApp> =
        decodificar(ListSerializer(BloqueadoApp.serializer()), rpc("listar_bloqueios", buildJsonObject { }))
            .filter { UUID.matches(it.id) && USUARIO.matches(it.usuario) }

    override suspend fun confirmarLeitura(): Boolean = rpc("minha_config_mensagens", buildJsonObject { }).trim() != "false"

    override suspend fun definirConfirmarLeitura(ativo: Boolean) { rpc("definir_confirmar_leitura", buildJsonObject { put("p_ativo", ativo) }) }

    override suspend fun denunciarMensagem(id: Long, motivo: MotivoDenuncia, detalhe: String?) {
        rpc("denunciar_mensagem", buildJsonObject {
            put("p_mensagem", idMensagem(id)); put("p_motivo", motivo.valorApi)
            if (!detalhe.isNullOrBlank()) put("p_detalhe", detalhe)
        })
    }

    // --- Instants ---

    override suspend fun instantsRecebidos(): List<InstantRecebido> =
        decodificar(ListSerializer(InstantRecebido.serializer()), rpc("instants_recebidos", buildJsonObject { }))

    override suspend fun instantsEnviados(): List<InstantEnviado> =
        decodificar(ListSerializer(InstantEnviado.serializer()), rpc("instants_enviados", buildJsonObject { }))

    override suspend fun instantDestinatarios(id: String): List<DestinatarioInstant> =
        decodificar(ListSerializer(DestinatarioInstant.serializer()), rpc("instant_destinatarios_do_autor", buildJsonObject { put("p_id", idValido(id)) })).take(200)

    override suspend fun abrirInstant(id: String): InstantAberto =
        decodificar(InstantAberto.serializer(), rpc("abrir_instant", buildJsonObject { put("p_id", idValido(id)) }))

    override suspend fun baixarInstant(arquivoPath: String): ByteArray {
        if (!CAMINHO_INSTANT.matches(arquivoPath)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val corpo = buildJsonObject { put("expiresIn", 30) }
        val bruto = autenticado { acesso ->
            requisicao("storage/v1/object/sign/instants/$arquivoPath").bearer(acesso).post(corpo.toString().toRequestBody(tipoJson)).build()
        }
        val relativo = decodificar(AssinaturaJson.serializer(), bruto).url ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        if (!relativo.startsWith("/object/sign/instants/")) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val url = base.newBuilder().addPathSegments("storage/v1").build().toString().trimEnd('/') + relativo
        return baixarImagem(url)
    }

    override suspend fun reagirInstant(id: String, reacao: String) {
        require(reacao in REACOES_INSTANT)
        rpc("reagir_instant", buildJsonObject { put("p_id", idValido(id)); put("p_reacao", reacao) })
    }

    /** Sobe o JPEG para `<usuário>/<id>.jpg` (nome gerado aqui) e chama `enviar_instant`; apaga o arquivo se o banco recusar. */
    override suspend fun enviarInstant(id: String, jpeg: ByteArray, legenda: String?): Int {
        val usuario = idValido(sessaoValida().usuarioId)
        val caminho = "$usuario/${idValido(id)}.jpg"
        autenticado { acesso ->
            requisicao("storage/v1/object/instants/$caminho").bearer(acesso).header("x-upsert", "false")
                .post(jpeg.toRequestBody("image/jpeg".toMediaType())).build()
        }
        try {
            return contagem(rpc("enviar_instant", buildJsonObject { put("p_id", id); if (!legenda.isNullOrBlank()) put("p_legenda", legenda) }))
        } catch (e: Exception) {
            runCatching { apagarDoBalde("instants", listOf(caminho)) }
            throw e
        }
    }

    override suspend fun desfazerInstant(id: String) {
        val caminho = rpc("desfazer_instant", buildJsonObject { put("p_id", idValido(id)) }).trim().trim('"')
        if (CAMINHO_INSTANT.matches(caminho)) runCatching { apagarDoBalde("instants", listOf(caminho)) }
    }

    override suspend fun silenciarInstants(usuario: String) {
        if (!USUARIO.matches(usuario)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id", "usuario" to "eq.$usuario", "limit" to "1").bearer(acesso).get().build()
        }
        val id = decodificar(ListSerializer(PerfilId.serializer()), linhas).firstOrNull()?.id ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        rpc("silenciar_instants", buildJsonObject { put("p_perfil", idValido(id)) })
    }

    // --- Configurações ---

    override suspend fun meuPerfilEditavel(): PerfilEditavel {
        val id = idValido(sessaoValida().usuarioId)
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id,usuario,nome,bio,cargo,setor,avatar_path", "id" to "eq.$id").bearer(acesso).get().build()
        }
        return decodificar(ListSerializer(PerfilEditavel.serializer()), linhas).firstOrNull() ?: throw ErroApi(ErroApi.Tipo.SEM_PERMISSAO)
    }

    @Serializable
    private data class AvatarLinha(@SerialName("avatar_path") val avatarPath: String? = null)

    /** Caminho da foto de um perfil (null = sem foto). O banco decide quem pode ler; só caminho no formato esperado passa. */
    suspend fun caminhoAvatar(perfilId: String): String? {
        val id = idValido(perfilId)
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "avatar_path", "id" to "eq.$id", "limit" to "1").bearer(acesso).get().build()
        }
        return decodificar(ListSerializer(AvatarLinha.serializer()), linhas).firstOrNull()?.avatarPath?.takeIf { CAMINHO_AVATAR.matches(it) }
    }

    override suspend fun atualizarPerfil(nome: String, usuario: String, bio: String, cargo: String, setor: String) {
        rpc("atualizar_perfil", buildJsonObject {
            put("p_nome", nome); put("p_usuario", usuario); put("p_bio", bio); put("p_cargo", cargo); put("p_setor", setor)
        })
    }

    /** Sobe o WebP para `<uid>/<uuid>.webp` (nome gerado aqui), define como foto e apaga a anterior. */
    override suspend fun definirAvatar(webp: ByteArray) {
        val uid = idValido(sessaoValida().usuarioId)
        val caminho = "$uid/${java.util.UUID.randomUUID()}.webp"
        autenticado { acesso ->
            requisicao("storage/v1/object/avatares/$caminho").bearer(acesso).header("x-upsert", "false")
                .post(webp.toRequestBody("image/webp".toMediaType())).build()
        }
        val antigo = try {
            rpc("definir_avatar", buildJsonObject { put("p_path", caminho) }).trim().trim('"')
        } catch (e: Exception) {
            runCatching { apagarDoBalde("avatares", listOf(caminho)) }
            throw e
        }
        if (CAMINHO_AVATAR.matches(antigo) && antigo != caminho) runCatching { apagarDoBalde("avatares", listOf(antigo)) }
    }

    override suspend fun removerAvatar() {
        val antigo = rpc("remover_avatar", buildJsonObject { }).trim().trim('"')
        if (CAMINHO_AVATAR.matches(antigo)) runCatching { apagarDoBalde("avatares", listOf(antigo)) }
    }

    override suspend fun baixarAvatar(caminho: String): ByteArray {
        if (!CAMINHO_AVATAR.matches(caminho)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val bruto = autenticado { acesso ->
            requisicao("storage/v1/object/sign/avatares/$caminho").bearer(acesso)
                .post(buildJsonObject { put("expiresIn", 60) }.toString().toRequestBody(tipoJson)).build()
        }
        val relativo = decodificar(AssinaturaJson.serializer(), bruto).url ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        if (!relativo.startsWith("/object/sign/avatares/")) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        return baixarImagem(base.newBuilder().addPathSegments("storage/v1").build().toString().trimEnd('/') + relativo)
    }

    override suspend fun silenciados(): List<Silenciado> =
        decodificar(ListSerializer(Silenciado.serializer()), rpc("instants_silenciados", buildJsonObject { })).take(200)

    override suspend fun desilenciar(usuario: String) {
        if (!USUARIO.matches(usuario)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id", "usuario" to "eq.$usuario", "limit" to "1").bearer(acesso).get().build()
        }
        val id = decodificar(ListSerializer(PerfilId.serializer()), linhas).firstOrNull()?.id ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        rpc("desilenciar_instants", buildJsonObject { put("p_perfil", idValido(id)) })
    }

    // --- Notificações ---

    override suspend fun listarNotificacoes(cursor: CursorFeed?, tamanho: Int): PaginaNotificacoes {
        val corpo = buildJsonObject {
            if (cursor != null) { put("p_cursor_em", cursor.criadoEm); put("p_cursor_id", idValido(cursor.id)) }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(NotificacaoApp.serializer()), rpc("listar_notificacoes", corpo))
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaNotificacoes(pagina, if (linhas.size > tamanho && ultimo != null) CursorFeed(ultimo.criadoEm, ultimo.id) else null)
    }

    override suspend fun naoLidas(): Int = contagem(rpc("notificacoes_nao_lidas", buildJsonObject { }))

    override suspend fun marcarTodasLidas() { rpc("marcar_notificacoes_lidas", buildJsonObject { }) }

    // --- Pessoas e perfis ---

    override suspend fun buscarPessoas(consulta: String, cursor: CursorPessoas?, tamanho: Int): PaginaPessoas {
        val corpo = buildJsonObject {
            put("p_q", consulta.trim().take(40))
            if (cursor?.nome != null) { put("p_cursor_nome", cursor.nome); put("p_cursor_id", idValido(cursor.id)) }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(PessoaApp.serializer()), rpc("buscar_pessoas", corpo))
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaPessoas(pagina, if (linhas.size > tamanho && ultimo?.nomeOrdem != null) CursorPessoas(ultimo.nomeOrdem, null, ultimo.id) else null)
    }

    override suspend fun listarSeguidores(perfilId: String, tipo: TipoLista, cursor: CursorPessoas?, tamanho: Int): PaginaPessoas {
        val corpo = buildJsonObject {
            put("p_perfil", idValido(perfilId)); put("p_tipo", tipo.valorApi)
            if (cursor?.criadoEm != null) { put("p_cursor_em", cursor.criadoEm); put("p_cursor_id", idValido(cursor.id)) }
            put("p_limite", tamanho + 1)
        }
        val linhas = decodificar(ListSerializer(PessoaApp.serializer()), rpc("listar_seguidores", corpo))
        val pagina = linhas.take(tamanho)
        val ultimo = pagina.lastOrNull()
        return PaginaPessoas(pagina, if (linhas.size > tamanho && ultimo?.criadoEm != null) CursorPessoas(null, ultimo.criadoEm, ultimo.id) else null)
    }

    override suspend fun perfilPorUsuario(usuario: String, meuId: String): PerfilCompleto? {
        if (!USUARIO.matches(usuario)) return null
        val linhas = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id,usuario,nome,bio,cargo,setor", "usuario" to "eq.$usuario", "limit" to "1")
                .bearer(acesso).get().build()
        }
        val p = decodificar(ListSerializer(PerfilPublico.serializer()), linhas).firstOrNull() ?: return null
        val seguidores = contar("seguidor", "seguido_id" to "eq.${idValido(p.id)}")
        val seguindo = contar("seguidor", "seguidor_id" to "eq.${p.id}")
        val sigo = if (p.id == meuId) 0 else contar("seguidor", "seguidor_id" to "eq.${idValido(meuId)}", "seguido_id" to "eq.${p.id}")
        val meSegue = if (p.id == meuId || sigo == 0) 0 else contar("seguidor", "seguidor_id" to "eq.${p.id}", "seguido_id" to "eq.${idValido(meuId)}")
        // Total de posts visíveis para quem olha (mesma RLS do feed); só para exibir.
        val publicacoes = contar("post", "autor_id" to "eq.${p.id}", coluna = "id")
        return PerfilCompleto(p, seguidores, seguindo, sigo > 0, p.id == meuId, meSegue > 0, publicacoes)
    }

    /** Conta linhas pelo cabeçalho Content-Range (sem baixar as linhas). */
    private suspend fun contar(tabela: String, vararg filtros: Pair<String, String>, coluna: String = "seguidor_id"): Int {
        var total: Int? = null
        autenticado(cabecalhos = { h -> total = h["Content-Range"]?.substringAfter('/')?.toIntOrNull() }) { acesso ->
            requisicao("rest/v1/$tabela", "select" to coluna, *filtros).bearer(acesso)
                .header("Prefer", "count=exact").header("Range-Unit", "items").header("Range", "0-0").get().build()
        }
        return total?.takeIf { it >= 0 } ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
    }

    override suspend fun seguir(id: String) { rpc("seguir", buildJsonObject { put("p_id", idValido(id)) }) }

    override suspend fun deixarDeSeguir(id: String) { rpc("deixar_de_seguir", buildJsonObject { put("p_id", idValido(id)) }) }

    // --- Eventos da empresa (funções evento_*: permissão, limite, contador e horário dos lembretes são do banco) ---

    override suspend fun listarEventos(aba: AbaEventos): List<ResumoEventoApp> =
        decodificar(ListSerializer(ResumoEventoApp.serializer()), rpc("evento_listar", buildJsonObject { put("p_aba", aba.valorApi) }))
            .filter { UUID.matches(it.id) && TEMPO_ISO.matches(it.inicio) && TEMPO_ISO.matches(it.terminaEm) }

    override suspend fun obterEvento(id: String): DetalheEventoApp {
        val e = decodificar(DetalheEventoApp.serializer(), rpc("evento_obter", buildJsonObject { put("p_id", idValido(id)) }))
        if (!UUID.matches(e.id) || !TEMPO_ISO.matches(e.inicio) || !TEMPO_ISO.matches(e.terminaEm)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        // O link só vira botão se for https (o banco já garante; aqui se confere de novo antes de entregar à tela).
        return e.copy(link = e.link?.takeIf { it.startsWith("https://") && " " !in it }, capa = e.capa?.takeIf { CAMINHO_POST.matches(it.path) })
    }

    override suspend fun lembrarEvento(id: String, vespera: Boolean, noDia: Boolean): RespostaLembrete =
        decodificar(
            RespostaLembrete.serializer(),
            rpc("evento_lembrar", buildJsonObject { put("p_evento", idValido(id)); put("p_vespera", vespera); put("p_no_dia", noDia) }),
        )

    override suspend fun souOrganizador(): Boolean = rpc("evento_sou_organizador", buildJsonObject { }).trim() == "true"

    /** O banco exige TODOS os parâmetros sem valor padrão: o que está vazio vai como null explícito, nunca omitido. */
    private fun parametrosEvento(d: DadosEvento): kotlinx.serialization.json.JsonObject = buildJsonObject {
        put("p_titulo", d.titulo); put("p_descricao", d.descricao); put("p_inicio", d.inicio)
        put("p_fim", d.fim?.let { JsonPrimitive(it) } ?: kotlinx.serialization.json.JsonNull)
        put("p_dia_inteiro", d.diaInteiro); put("p_local", d.local); put("p_endereco", d.endereco)
        put("p_link", d.link?.let { JsonPrimitive(it) } ?: kotlinx.serialization.json.JsonNull)
    }

    private fun jsonDaCapa(caminho: String, c: ImagemParaPublicar): kotlinx.serialization.json.JsonObject = buildJsonObject {
        put("path", caminho); put("largura", c.imagem.largura); put("altura", c.imagem.altura)
        if (!c.alt.isNullOrBlank()) put("alt", c.alt.trim().take(200))
    }

    private suspend fun subirCapa(caminho: String, c: ImagemParaPublicar) {
        autenticado { acesso ->
            requisicao("storage/v1/object/posts/$caminho").bearer(acesso).header("x-upsert", "false")
                .post(c.imagem.bytes.toRequestBody("image/webp".toMediaType())).build()
        }
    }

    override suspend fun criarEvento(dados: DadosEvento, capa: ImagemParaPublicar?): String {
        val usuario = idValido(sessaoValida().usuarioId)
        val postId = java.util.UUID.randomUUID().toString()
        val caminho = capa?.let { "$usuario/$postId/0.webp" }
        if (capa != null && caminho != null) subirCapa(caminho, capa)
        try {
            val corpo = buildJsonObject {
                put("p_post", postId)
                parametrosEvento(dados).forEach { (k, v) -> put(k, v) }
                if (capa != null && caminho != null) put("p_capa", jsonDaCapa(caminho, capa))
            }
            val resposta = decodificar(RespostaCriarEvento.serializer(), rpc("evento_criar", corpo))
            if (!UUID.matches(resposta.id)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
            return resposta.id
        } catch (e: Exception) {
            if (caminho != null) runCatching { apagarImagens(listOf(caminho)) }
            throw e
        }
    }

    @Serializable private data class RespostaCriarEvento(val id: String)

    override suspend fun editarEvento(id: String, postId: String?, capaAtual: String?, dados: DadosEvento, capa: ImagemParaPublicar?, removerCapa: Boolean) {
        val usuario = idValido(sessaoValida().usuarioId)
        var novoCaminho: String? = null
        if (capa != null) {
            val post = idValido(postId ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA))
            // Nome novo (nunca sobrescreve o arquivo da capa em uso): a posição livre de 0 a 3, como na web.
            for (k in 0..3) {
                val caminho = "$usuario/$post/$k.webp"
                if (caminho == capaAtual) continue
                try { subirCapa(caminho, capa); novoCaminho = caminho; break } catch (e: ErroApi) { if (k == 3) throw e }
            }
            if (novoCaminho == null) throw ErroApi(ErroApi.Tipo.SERVIDOR)
        }
        val enviado: String? = novoCaminho
        try {
            val corpo = buildJsonObject {
                put("p_id", idValido(id))
                parametrosEvento(dados).forEach { (k, v) -> put(k, v) }
                put("p_capa", if (capa != null && enviado != null) jsonDaCapa(enviado, capa) else kotlinx.serialization.json.JsonNull)
                put("p_remover_capa", removerCapa && capa == null)
            }
            rpc("evento_editar", corpo)
        } catch (e: Exception) {
            if (enviado != null) runCatching { apagarImagens(listOf(enviado)) }
            throw e
        }
    }

    override suspend fun cancelarEvento(id: String, motivo: String?) {
        rpc("evento_cancelar", buildJsonObject {
            put("p_id", idValido(id))
            put("p_motivo", motivo?.trim()?.takeIf { it.isNotEmpty() }?.take(300)?.let { JsonPrimitive(it) } ?: kotlinx.serialization.json.JsonNull)
        })
    }

    override suspend fun removerEvento(id: String, motivo: String) {
        rpc("evento_remover", buildJsonObject { put("p_id", idValido(id)); put("p_motivo", motivoAdmin(motivo)) })
    }

    override suspend fun listarOrganizadores(): List<OrganizadorApp> =
        decodificar(ListSerializer(OrganizadorApp.serializer()), rpc("evento_listar_organizadores", buildJsonObject { }))
            .filter { UUID.matches(it.perfilId) && USUARIO.matches(it.usuario) }

    override suspend fun concederOrganizador(usuario: String) {
        val alvo = perfilIdDoUsuario(usuario)
        rpc("evento_conceder_organizador", buildJsonObject { put("p_perfil", alvo) })
    }

    override suspend fun revogarOrganizador(perfilId: String) {
        rpc("evento_revogar_organizador", buildJsonObject { put("p_perfil", idAdmin(perfilId)) })
    }

    override suspend fun listarEditoresAgenda(): List<OrganizadorApp> =
        decodificar(ListSerializer(OrganizadorApp.serializer()), rpc("agenda_listar_editores", buildJsonObject { }))
            .filter { UUID.matches(it.perfilId) && USUARIO.matches(it.usuario) }

    override suspend fun concederEditorAgenda(usuario: String) {
        val alvo = perfilIdDoUsuario(usuario)
        rpc("agenda_conceder_editor", buildJsonObject { put("p_perfil", alvo) })
    }

    override suspend fun revogarEditorAgenda(perfilId: String) {
        rpc("agenda_revogar_editor", buildJsonObject { put("p_perfil", idAdmin(perfilId)) })
    }

    // --- Temas festivos: exceções (membro lê) e gestão (administrador com 2FA; o banco confere, limita e audita) ---

    override suspend fun boletimPendente(): String = rpc("boletim_pendente", buildJsonObject { }).take(20_000)

    override suspend fun marcarBoletimLido(id: String) {
        rpc("boletim_marcar_lido", buildJsonObject { put("p_id", idValido(id)) })
    }

    // --- Aniversários (ticket 69): permissão, teto de mudanças, visibilidade (mútuos) e geração do cartão são do banco ---

    override suspend fun aniversarioDoPerfil(perfilId: String): br.com.jrlemedev.estagram.aniversarios.DataAniversario? =
        br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios.lerDataDoPerfil(rpc("aniversario_do_perfil", buildJsonObject { put("p_perfil", idValido(perfilId)) }).take(2_000))

    override suspend fun salvarAniversario(mes: Int, dia: Int) {
        require(br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios.lerData(mes, dia) != null)
        rpc("aniversario_definir", buildJsonObject { put("p_mes", mes); put("p_dia", dia) })
    }

    override suspend fun removerAniversario() { rpc("aniversario_remover", buildJsonObject { }) }

    override suspend fun aniversariantesDoMes(ano: Int, mes: Int): List<br.com.jrlemedev.estagram.aniversarios.Aniversariante> {
        require(ano in 2020..2100 && mes in 1..12)
        return br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios.lerLista(rpc("aniversariantes_do_mes", buildJsonObject { put("p_ano", ano); put("p_mes", mes) }).take(120_000))
    }

    override suspend fun marcarCartaoVisto(postId: String) { rpc("aniversario_marcar_visto", buildJsonObject { put("p_post", idValido(postId)) }) }

    override suspend fun ocultarCartao(postId: String) { rpc("aniversario_ocultar_cartao", buildJsonObject { put("p_post", idValido(postId)) }) }

    override suspend fun excecoesFestivas(): String = rpc("festivo_excecoes", buildJsonObject { }).take(20_000)

    override suspend fun desligarFesta(festa: String, ano: Int, desligar: Boolean) {
        require(FESTA.matches(festa) && ano in 2026..2100)
        rpc("admin_festivo_desligar", buildJsonObject { put("p_festa", festa); put("p_ano", ano); put("p_desligar", desligar) })
    }

    override suspend fun criarFestaExtra(nome: String, saudacao: String?, paleta: String, inicio: java.time.LocalDate, fim: java.time.LocalDate) {
        require(FESTA.matches(paleta) && nome.length <= 80 && (saudacao?.length ?: 0) <= 120)
        rpc("admin_festivo_extra_criar", buildJsonObject {
            put("p_nome", nome); put("p_saudacao", saudacao?.let { JsonPrimitive(it) } ?: JsonNull); put("p_paleta", paleta)
            put("p_inicio", inicio.toString()); put("p_fim", fim.toString())
        })
    }

    override suspend fun removerFestaExtra(id: String) { rpc("admin_festivo_extra_remover", buildJsonObject { put("p_id", idAdmin(id)) }) }

    /** Procura o membro pelo @usuário (formato conferido antes); quem decide se pode receber a permissão é o banco. */
    private suspend fun perfilIdDoUsuario(usuario: String): String {
        val u = usuario.trim().removePrefix("@").lowercase()
        require(USUARIO.matches(u))
        val perfis = autenticado { acesso ->
            requisicao("rest/v1/perfil", "select" to "id,usuario", "usuario" to "eq.$u").bearer(acesso).get().build()
        }
        return decodificar(ListSerializer(LinhaPerfilUsuario.serializer()), perfis).firstOrNull { UUID.matches(it.id) }?.id
            ?: throw ErroApi(ErroApi.Tipo.SERVIDOR, "perfil_nao_encontrado")
    }

    // --- Publicar ---

    /**
     * Sobe as imagens para o balde privado (caminho `<usuário>/<post>/<posição>.webp`, gerado aqui, nunca vindo do usuário)
     * e só então chama `publicar_post`. Se qualquer passo falhar, apaga o que já subiu. A decisão final é do banco.
     */
    override suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>) = publicar(texto, imagens, null)

    override suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>, tema: String?) {
        require(imagens.size <= 4)
        require(tema == null || EstagramTemasPost.porId(tema) != null)
        val usuario = idValido(sessaoValida().usuarioId)
        val postId = java.util.UUID.randomUUID().toString()
        val enviados = mutableListOf<String>()
        try {
            for ((i, item) in imagens.withIndex()) {
                val caminho = "$usuario/$postId/$i.webp"
                autenticado { acesso ->
                    requisicao("storage/v1/object/posts/$caminho").bearer(acesso).header("x-upsert", "false")
                        .post(item.imagem.bytes.toRequestBody("image/webp".toMediaType())).build()
                }
                enviados += caminho
            }
            val lista = kotlinx.serialization.json.buildJsonArray {
                imagens.forEachIndexed { i, item ->
                    add(buildJsonObject {
                        put("path", enviados[i]); put("largura", item.imagem.largura); put("altura", item.imagem.altura)
                        if (!item.alt.isNullOrBlank()) put("alt", item.alt)
                    })
                }
            }
            rpc("publicar_post", buildJsonObject { put("p_id", postId); put("p_texto", texto); put("p_imagens", lista); if (tema != null) put("p_tema", tema) })
        } catch (e: Exception) {
            if (enviados.isNotEmpty()) runCatching { apagarImagens(enviados) }
            throw e
        }
    }

    private suspend fun apagarImagens(caminhos: List<String>) = apagarDoBalde("posts", caminhos)

    private suspend fun apagarDoBalde(balde: String, caminhos: List<String>) {
        require(balde == "posts" || balde == "instants" || balde == "avatares")
        val corpo = buildJsonObject { put("prefixes", kotlinx.serialization.json.buildJsonArray { caminhos.forEach { add(JsonPrimitive(it)) } }) }
        autenticado { acesso ->
            requisicao("storage/v1/object/$balde").bearer(acesso).delete(corpo.toString().toRequestBody(tipoJson)).build()
        }
    }

    /** Registra o token do FCM deste aparelho para a conta logada (o banco limita a 5 aparelhos e 20 registros por hora). */
    suspend fun pushRegistrar(token: String) {
        if (!br.com.jrlemedev.estagram.push.ValidacaoPush.TOKEN.matches(token)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        rpc("push_android_registrar", buildJsonObject { put("p_token", token) })
    }

    suspend fun pushRemover(token: String) {
        if (!br.com.jrlemedev.estagram.push.ValidacaoPush.TOKEN.matches(token)) return
        rpc("push_android_remover", buildJsonObject { put("p_token", token) })
    }

    override suspend fun sugerirMencoes(consulta: String): List<SugestaoMencao> {
        if (!CONSULTA_MENCAO.matches(consulta)) return emptyList()
        return decodificar(ListSerializer(SugestaoMencao.serializer()), rpc("sugerir_mencoes", buildJsonObject { put("p_q", consulta) })).take(8)
    }

    // --- Imagens (Storage) ---

    /**
     * URLs assinadas de curta duração para imagens de posts (bucket privado "posts"). Devolve só as que o servidor
     * assinou, e só se apontarem para este mesmo projeto e bucket (nada de URL de fora vira download).
     */
    suspend fun urlsAssinadasDePosts(caminhos: List<String>): Map<String, String> {
        val validos = caminhos.filter { CAMINHO_POST.matches(it) }.distinct().take(MAX_URLS_POR_PEDIDO)
        if (validos.isEmpty()) return emptyMap()
        val corpo = buildJsonObject {
            put("expiresIn", VALIDADE_URL_S)
            put("paths", kotlinx.serialization.json.JsonArray(validos.map { JsonPrimitive(it) }))
        }
        val bruto = autenticado { acesso ->
            requisicao("storage/v1/object/sign/posts").bearer(acesso).post(corpo.toString().toRequestBody(tipoJson)).build()
        }
        val itens = decodificar(ListSerializer(AssinaturaJson.serializer()), bruto)
        val saida = HashMap<String, String>()
        for (i in itens) {
            val caminho = i.path ?: continue
            val relativo = i.url ?: continue
            if (caminho !in validos || !relativo.startsWith("/object/sign/posts/")) continue
            val url = base.newBuilder().addPathSegments("storage/v1").build().toString().trimEnd('/') + relativo
            val ok = url.toHttpUrlOrNull()
            if (ok != null && ok.host == base.host && ok.isHttps == base.isHttps) saida[caminho] = url
        }
        return saida
    }

    /** Baixa uma imagem por URL assinada (já vem com o token na URL). Teto de 8 MB. */
    suspend fun baixarImagem(url: String): ByteArray = withContext(Dispatchers.IO) {
        val u = url.toHttpUrlOrNull()
        if (u == null || u.host != base.host || u.isHttps != base.isHttps) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
        val resp = try {
            http.newCall(Request.Builder().url(u).header("Accept", "image/*").get().build()).execute()
        } catch (_: IOException) {
            throw ErroApi(ErroApi.Tipo.SEM_REDE)
        }
        resp.use {
            if (!it.isSuccessful) throw ErroApi(ErroApi.Tipo.SERVIDOR)
            val fonte = it.body.source()
            if (fonte.request(LIMITE_IMAGEM + 1)) throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
            fonte.readByteArray()
        }
    }

    // --- Internos ---

    private suspend fun sessaoValida(): Sessao {
        val s = atual ?: throw ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
        return if (s.expiraEmS - agoraS() > MARGEM_RENOVACAO_S) s else renovar(s)
    }

    /** Uma renovação por vez: o token de renovação é de uso único, duas em paralelo derrubariam a sessão. */
    private suspend fun renovar(antiga: Sessao): Sessao = trava.withLock {
        val agora = atual ?: throw ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
        if (agora.renovacao != antiga.renovacao) return agora // outra chamada já renovou
        val corpo = buildJsonObject { put("refresh_token", antiga.renovacao) }
        val resp = try {
            executar(
                requisicao("auth/v1/token", "grant_type" to "refresh_token").post(corpo.toString().toRequestBody(tipoJson)).build(),
            ) { if (it in 400..403) ErroApi.Tipo.SESSAO_EXPIRADA else null }
        } catch (e: ErroApi) {
            if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) {
                armazem.limpar()
                atual = null
            }
            throw e
        }
        val nova = decodificar(RespostaToken.serializer(), resp).paraSessao(usuarioId = antiga.usuarioId)
        guardar(nova)
        nova
    }

    private suspend fun autenticado(cabecalhos: ((okhttp3.Headers) -> Unit)? = null, montar: (String) -> Request): String {
        var s = sessaoValida()
        try {
            return executar(montar(s.acesso), cabecalhos) { if (it == 401) ErroApi.Tipo.SESSAO_EXPIRADA else if (it == 403) ErroApi.Tipo.SEM_PERMISSAO else null }
        } catch (e: ErroApi) {
            if (e.tipo != ErroApi.Tipo.SESSAO_EXPIRADA) throw e
        }
        // 401: o token pode ter sido invalidado no servidor. Uma tentativa de renovar e repetir; depois, desiste.
        s = renovar(s)
        return executar(montar(s.acesso), cabecalhos) { if (it == 401) ErroApi.Tipo.SESSAO_EXPIRADA else if (it == 403) ErroApi.Tipo.SEM_PERMISSAO else null }
    }

    private fun requisicao(caminho: String, vararg consulta: Pair<String, String>): Request.Builder {
        val url = base.newBuilder().addPathSegments(caminho).apply { consulta.forEach { (k, v) -> addQueryParameter(k, v) } }.build()
        return Request.Builder().url(url).header("apikey", chavePublicavel).header("Accept", "application/json")
    }

    private fun Request.Builder.bearer(acesso: String) = header("Authorization", "Bearer $acesso")

    private fun RespostaToken.paraSessao(usuarioId: String? = null) = Sessao(
        acesso = acesso,
        renovacao = renovacao,
        expiraEmS = agoraS() + expiraEmSegundos,
        usuarioId = user?.id ?: usuarioId ?: throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA),
    )

    private fun <T> decodificar(serializador: kotlinx.serialization.KSerializer<T>, texto: String): T = try {
        json.decodeFromString(serializador, texto)
    } catch (_: Exception) {
        throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
    }

    /**
     * Executa fora da thread principal e traduz o resultado. [mapa] diz que erro um código HTTP representa
     * neste contexto; o que não for mapeado vira SERVIDOR (5xx), LIMITE (429) ou SEM_PERMISSAO.
     */
    private suspend fun executar(req: Request, cabecalhos: ((okhttp3.Headers) -> Unit)? = null, mapa: (Int) -> ErroApi.Tipo?): String = withContext(Dispatchers.IO) {
        val resp: Response = try {
            http.newCall(req).execute()
        } catch (_: IOException) {
            throw ErroApi(ErroApi.Tipo.SEM_REDE)
        }
        resp.use {
            val texto = lerLimitado(it)
            if (it.isSuccessful) { cabecalhos?.invoke(it.headers); return@use texto }
            val tipo = mapa(it.code) ?: if (it.code == 429) ErroApi.Tipo.LIMITE else ErroApi.Tipo.SERVIDOR
            throw ErroApi(tipo, codigoDoBanco(texto))
        }
    }

    /** O banco levanta erros com um código curto ("limite_acoes"); só os de uma lista fixa passam adiante. */
    private fun codigoDoBanco(texto: String): String? = try {
        (json.parseToJsonElement(texto) as? JsonObject)?.get("message")?.let { (it as? JsonPrimitive)?.content }
            ?.takeIf { it in CODIGOS_DO_BANCO }
            // Erros do Auth (ex.: senha fraca) trazem o código em "error_code".
            ?: (json.parseToJsonElement(texto) as? JsonObject)?.get("error_code")?.let { (it as? JsonPrimitive)?.content }
                ?.takeIf { it in CODIGOS_DO_BANCO }
    } catch (_: Exception) { null }

    // Teto de 2 MB por resposta: um servidor (ou intermediário) mal-intencionado não esgota a memória.
    private fun lerLimitado(resp: Response): String {
        val corpo = resp.body
        val fonte = corpo.source()
        if (!fonte.request(LIMITE_RESPOSTA + 1)) return fonte.readUtf8()
        throw ErroApi(ErroApi.Tipo.RESPOSTA_INVALIDA)
    }

    companion object {
        const val TAMANHO_PAGINA = 20
        private const val MARGEM_RENOVACAO_S = 60L
        private const val LIMITE_RESPOSTA = 2L * 1024 * 1024
        private const val LIMITE_IMAGEM = 8L * 1024 * 1024
        private const val VALIDADE_URL_S = 300
        private const val MAX_URLS_POR_PEDIDO = 8
        // Caminhos gerados pelo servidor: pastas e arquivo de letras, números, _ e -, com extensão de imagem.
        private val CAMINHO_POST = Regex("^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,3}/[A-Za-z0-9_-]{1,64}\\.(jpg|jpeg|png|webp)$")
        val DURACOES_ENQUETE_MIN = setOf(60, 360, 1440, 4320, 10080)
        private val NOME_RPC = Regex("^[a-z_]{3,40}$")
        private val FESTA = Regex("^[A-Za-z]{2,20}$")
        private val CAMINHO_PAGINA = Regex("^/(?!/)[A-Za-z0-9/_.@~%-]{0,198}$")
        val CODIGOS_DO_BANCO = setOf(
            "senha_fraca", "senha_invalida", "codigo_invalido", "weak_password", "same_password",
            "limite_acoes", "limite_comentarios", "limite_posts", "limite_denuncias", "janela_expirada", "post_nao_encontrado",
            "comentario_nao_encontrado", "texto_invalido", "comentario_vazio", "post_vazio", "alvo_nao_encontrado", "denuncia_propria",
            "imagens_invalidas", "mencoes_excesso", "limite_mencoes", "limite_todos", "sem_permissao", "seguir_si_mesmo", "perfil_nao_encontrado",
            "limite_instants", "sem_destinatarios", "arquivo_invalido", "instant_indisponivel", "ja_reagiu", "reacao_invalida", "perfil_invalido", "limite_silenciados",
            "figurinha_nao_encontrada", "figurinha_invalida", "figurinha_indisponivel", "limite_figurinhas",
            "limite_tickets", "ticket_invalido", "pedido_invalido",
            "estado_invalido", "acao_nao_permitida", "membro_anonimizado", "denuncia_nao_encontrada", "motivo_invalido", "acao_invalida", "recorte_indisponivel",
            "email_invalido", "convite_aberto", "ja_cadastrado", "limite_convites",
            "tema_invalido", "tema_indisponivel", "limite_temas", "aniversario_invalido", "limite_aniversario",
            "enquete_invalida", "enquete_encerrada", "opcao_invalida", "limite_votos", "token_invalido",
            "limite_mensagens", "limite_conversas", "conversa_indisponivel", "mensagem_invalida", "mensagem_nao_editavel",
            "titulo_invalido", "local_invalido", "descricao_invalida", "link_invalido", "datas_invalidas", "capa_invalida", "limite_eventos",
            "limite_lembretes", "evento_cancelado", "evento_encerrado", "evento_nao_encontrado", "evento_invalido", "lembrete_passado", "lembrete_invalido",
            "nome_invalido", "bio_invalida", "cargo_setor_invalido", "usuario_formato", "usuario_reservado", "usuario_indisponivel", "usuario_troca_recente", "usuario_invalido",
        )
        private val CAMINHO_INSTANT = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\\.jpg$")
        private val CAMINHO_AVATAR = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\\.webp$")
        private val CAMINHO_FIGURINHA = Regex("^(som/)?[0-9a-f]{64}\\.(webp|m4a|ogg|webm|mp3)$")
        const val TAMANHO_MAX_FIGURINHA_ESTATICA = 102_400
        const val TAMANHO_MAX_SOM = 40_960
        val REACOES_INSTANT = setOf("coracao", "riso", "surpresa", "triste", "joia", "fogo")
        private val USUARIO = Regex("^[a-z0-9_.]{3,30}$")
        private val TEMPO_ISO = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,6})?(Z|[+-]\\d{2}(:\\d{2})?)$")
        private val CODIGO_6 = Regex("^[0-9]{6}$")
        private val TOKEN_CONVITE = Regex("^[A-Za-z0-9_-]{16,128}$")
        private val STATUS_TICKET = setOf("aberto", "em_analise", "resolvido", "descartado")
        private val CONSULTA_MENCAO = Regex("^[a-z0-9_.]{0,30}$")
        private val UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    }
}
