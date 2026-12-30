package br.com.jrlemedev.estagram.sessao

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.Jwt
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.ResultadoEntrada
import br.com.jrlemedev.estagram.rede.SupabaseApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface EstadoSessao {
    data object Iniciando : EstadoSessao
    data class SemConexao(val tentando: Boolean = false) : EstadoSessao
    data class Deslogado(val erro: String? = null, val ocupado: Boolean = false, val aviso: String? = null) : EstadoSessao
    data class PedeMfa(val fatorId: String, val parcial: Sessao, val erro: String? = null, val ocupado: Boolean = false) : EstadoSessao
    /** Tela "Esqueceu a senha?": @usuário, código liberado pelo admin e senha nova (sem e-mail). */
    data class RecuperarSenha(
        val usuario: String = "",
        val erro: String? = null,
        val ocupado: Boolean = false,
        /** Pedido de liberação enviado ao administrador (a mensagem é a mesma exista a conta ou não). */
        val pedidoEnviado: Boolean = false,
    ) : EstadoSessao
    data class Logado(val perfil: PerfilApp) : EstadoSessao
}

object Mensagens {
    const val CREDENCIAIS = "E-mail, usuário ou senha incorretos."
    const val CODIGO = "Código inválido ou expirado. Confira o relógio do aparelho."
    const val LIMITE = "Muitas tentativas. Aguarde um minuto e tente de novo."
    const val SEM_REDE = "Sem conexão. Verifique a internet e tente de novo."
    const val GENERICO = "Não foi possível concluir. Tente novamente."
    const val EXPIRADA = "Sua sessão expirou. Entre de novo."
    const val INDISPONIVEL = "Esta conta não está disponível."
    const val ADMIN_SEM_2FA = "Administradores precisam do 2FA ativo. Configure na versão web e entre de novo."
    const val EMAIL_INVALIDO = "Digite um e-mail válido."
    const val IDENTIFICADOR_INVALIDO = "Digite seu e-mail ou @usuário."
    const val SENHA_VAZIA = "Digite a senha."
    const val CODIGO_FORMATO = "Digite os 6 dígitos do aplicativo."
    /** Igual para conta existente ou não: não revela quem tem conta. */
    const val RECUPERACAO_CODIGO_FORMATO = "Digite o código de 6 dígitos que o administrador passou para você."
    const val RECUPERACAO_CODIGO = "Código inválido ou vencido. Peça um novo código ao administrador."
    const val RECUPERACAO_USUARIO = "Informe o seu @usuário."
    const val SENHA_CURTA = "A senha deve ter de 8 a 72 caracteres."
    const val SENHAS_DIFERENTES = "A confirmação da senha não confere."
    const val SENHA_FRACA = "Senha fraca demais. Use uma senha mais longa e menos comum."
    const val SENHA_ALTERADA = "Senha alterada. Entre com a senha nova."

    fun de(e: ErroApi) = when (e.tipo) {
        ErroApi.Tipo.CREDENCIAIS -> CREDENCIAIS
        ErroApi.Tipo.CODIGO_INVALIDO -> CODIGO
        ErroApi.Tipo.LIMITE -> LIMITE
        ErroApi.Tipo.SEM_REDE -> SEM_REDE
        ErroApi.Tipo.SESSAO_EXPIRADA -> EXPIRADA
        else -> GENERICO
    }
}

/** Mensagens fixas para erros de posts e comentários. Nunca mostram texto vindo do servidor. */
fun Mensagens.dePost(e: ErroApi): String = when (e.codigo) {
    "limite_acoes" -> "Muitas ações em pouco tempo. Aguarde um minuto."
    "nome_invalido" -> "O nome precisa ter de 1 a 60 caracteres."
    "bio_invalida" -> "A bio pode ter no máximo 160 caracteres."
    "cargo_setor_invalido" -> "Cargo e setor podem ter no máximo 60 caracteres."
    "usuario_formato", "usuario_invalido" -> "Usuário inválido: use de 3 a 30 letras minúsculas, números, _ ou ponto."
    "usuario_reservado", "usuario_indisponivel" -> "Este usuário não está disponível. Escolha outro."
    "usuario_troca_recente" -> "O usuário só pode ser trocado uma vez a cada 30 dias."
    "limite_comentarios" -> "Você comentou muito em pouco tempo. Aguarde um minuto."
    "figurinha_nao_encontrada", "figurinha_indisponivel" -> "Essa figurinha não está mais disponível. Escolha outra."
    "figurinha_invalida" -> "Não foi possível usar essa figurinha. Tente outra imagem."
    "limite_figurinhas" -> "Limite de figurinhas atingido (30 criadas por pessoa, 20 por dia e 20 usos por hora)."
    "limite_denuncias" -> "Limite de denúncias por hora atingido. Tente mais tarde."
    "janela_expirada" -> "O prazo de 30 minutos para editar já passou."
    "post_nao_encontrado" -> "Este post não está mais disponível."
    "comentario_nao_encontrado" -> "Este comentário não está mais disponível."
    "alvo_nao_encontrado" -> "Este conteúdo não está mais disponível."
    "texto_invalido", "comentario_vazio", "post_vazio" -> "Confira o texto: ele não pode ficar vazio nem ter caracteres inválidos."
    "denuncia_propria" -> "Você não pode denunciar o seu próprio conteúdo."
    "limite_instants" -> "Você atingiu o limite de 20 Instants por dia."
    "sem_destinatarios" -> "Você ainda não tem seguidores mútuos. Instants vão só para quem você segue e segue você."
    "arquivo_invalido" -> "Não foi possível enviar a foto. Tire outra e tente de novo."
    "instant_indisponivel" -> "Este Instant não está mais disponível."
    "ja_reagiu" -> "Você já reagiu a este Instant."
    "reacao_invalida" -> "Reação inválida."
    "perfil_invalido" -> "Esta pessoa não está disponível."
    "limite_silenciados" -> "Você atingiu o limite de pessoas silenciadas."
    "seguir_si_mesmo" -> "Você não pode seguir a si mesmo."
    "perfil_nao_encontrado" -> "Esta pessoa não está mais disponível."
    "limite_posts" -> "Você atingiu o limite de publicações por hora. Tente de novo mais tarde."
    "imagens_invalidas" -> "Não foi possível anexar as imagens. Remova e adicione de novo."
    "mencoes_excesso" -> "Marque no máximo 5 pessoas por publicação."
    "limite_mencoes" -> "Você atingiu o limite de 30 marcações por dia. Tente de novo mais tarde."
    "limite_todos" -> "Você já usou o @todos 3 vezes nas últimas 24 horas. Tente de novo mais tarde."
    "sem_permissao" -> "Sua conta não pode publicar agora."
    "token_invalido" -> "Não foi possível ativar os avisos neste aparelho."
    "tema_invalido" -> "Esse tema não existe. Escolha um da lista."
    "tema_indisponivel" -> "Este post não aceita tema."
    "limite_temas" -> "Você já aplicou ${br.com.jrlemedev.estagram.design.EstagramTemasPost.APLICACOES} temas nas últimas ${br.com.jrlemedev.estagram.design.EstagramTemasPost.HORAS} horas. Publique sem tema ou tente mais tarde."
    "aniversario_invalido" -> "Confira a data de aniversário: escolha um dia e um mês que existam."
    "limite_aniversario" -> "Você já mudou a data 3 vezes nos últimos 30 dias. Tente de novo mais tarde."
    "enquete_invalida" -> "Confira a enquete: de 2 a 4 opções diferentes, de até 40 caracteres cada."
    "enquete_encerrada" -> "Esta enquete já foi encerrada."
    "opcao_invalida" -> "Essa opção não existe mais. Atualize o feed."
    "limite_votos" -> "Muitos votos seguidos. Aguarde um minuto."
    else -> de(e)
}

object Validacao {
    private val EMAIL = Regex("^[^\\s@]{1,64}@[^\\s@]{1,255}\\.[^\\s@]{2,}$")
    fun email(v: String) = v.length <= 254 && EMAIL.matches(v)
    fun senha(v: String) = v.isNotEmpty() && v.length <= 200
    fun codigoTotp(v: String) = v.length == 6 && v.all { it in '0'..'9' }
    fun senhaNova(v: String) = v.length in 8..72
    private val USUARIO = Regex("^[a-z0-9_.]{3,30}$")
    fun usuario(v: String) = USUARIO.matches(v)
    fun normalizarEmail(v: String) = v.trim().lowercase()

    /** O que a pessoa digitou na entrada: um e-mail, um @usuário (com ou sem @) ou nada que sirva. */
    sealed interface Identificador {
        data class Email(val valor: String) : Identificador
        data class Usuario(val valor: String) : Identificador
        data object Invalido : Identificador
    }
    fun identificador(bruto: String): Identificador {
        val t = bruto.trim().lowercase()
        if (t.contains('@') && !t.startsWith('@')) return if (email(t)) Identificador.Email(t) else Identificador.Invalido
        val u = t.removePrefix("@")
        return if (usuario(u) && !u.contains("..")) Identificador.Usuario(u) else Identificador.Invalido
    }

    // Mesma regra do banco: pontos de código (não "chars"), sem caracteres de controle além de quebra de linha e tab.
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")
    fun pontos(v: String) = v.codePointCount(0, v.length)
    fun textoComentario(v: String): Boolean { val t = v.trim(); return t.isNotEmpty() && pontos(t) <= 500 && !CONTROLE.containsMatchIn(t) }
    fun textoAlternativo(v: String) = pontos(v) <= 200 && !CONTROLE.containsMatchIn(v)
    fun textoPost(v: String): Boolean { val t = v.trim(); return pontos(t) <= 280 && !CONTROLE.containsMatchIn(t) }
}

class SessaoViewModel(
    private val api: SupabaseApi,
    private val acesso: PreferenciasAcesso = PreferenciasAcessoEmMemoria(),
    private val cache: CacheLocal? = null,
    private val agoraMs: () -> Long = System::currentTimeMillis,
    /** Roda antes de encerrar a sessão (ex.: tirar o aparelho do push enquanto ainda há token de acesso). */
    private val antesDeSair: suspend () -> Unit = {},
    /** Roda no início e no fim de toda saída da conta, sem esperar a rede (ex.: esconder o conteúdo do widget). */
    private val aoEncerrar: () -> Unit = {},
) : ViewModel() {
    /** Para a tela de entrada: e-mail salvo e estado da caixa "Lembrar". */
    val emailLembrado: String? get() = acesso.emailLembrado()
    val lembrarAtivo: Boolean get() = acesso.lembrarAtivo()

    private val _estado = MutableStateFlow<EstadoSessao>(EstadoSessao.Iniciando)
    val estado: StateFlow<EstadoSessao> = _estado.asStateFlow()

    init { iniciar() }

    fun iniciar() {
        if (api.sessaoAtual == null) { _estado.value = EstadoSessao.Deslogado(); return }
        _estado.value = EstadoSessao.Iniciando
        viewModelScope.launch { concluirEntrada(aoFalharSemRede = true) }
    }

    /** Depois de editar o perfil: atualiza o nome e o @usuário mostrados no app (e guardados para abrir sem internet). */
    fun perfilAtualizado(nome: String, usuario: String) {
        val atual = _estado.value as? EstadoSessao.Logado ?: return
        val novo = atual.perfil.copy(nome = nome, usuario = usuario)
        _estado.value = EstadoSessao.Logado(novo)
        cache?.gravarPerfil(novo.id, novo, agoraMs())
    }

    /** Entra pelo e-mail ou pelo @usuário (o banco só entrega o e-mail da conta a quem acerta a senha). */
    fun entrar(identificadorBruto: String, senha: String, lembrar: Boolean = false) {
        val id = Validacao.identificador(identificadorBruto)
        if (id is Validacao.Identificador.Invalido) { _estado.value = EstadoSessao.Deslogado(Mensagens.IDENTIFICADOR_INVALIDO); return }
        if (!Validacao.senha(senha)) { _estado.value = EstadoSessao.Deslogado(Mensagens.SENHA_VAZIA); return }
        _estado.value = EstadoSessao.Deslogado(ocupado = true)
        viewModelScope.launch {
            try {
                val email = when (id) {
                    is Validacao.Identificador.Email -> id.valor
                    is Validacao.Identificador.Usuario -> api.emailDoLogin(id.valor, senha) ?: throw ErroApi(ErroApi.Tipo.CREDENCIAIS)
                    Validacao.Identificador.Invalido -> return@launch
                }
                val r = api.entrar(email, senha)
                // Senha aceita: só agora vale lembrar (ou esquecer) o que a pessoa digitou (e-mail ou @usuário).
                val digitado = when (id) { is Validacao.Identificador.Usuario -> "@" + id.valor; else -> email }
                if (lembrar) acesso.lembrar(digitado) else acesso.esquecer()
                when (r) {
                    is ResultadoEntrada.PrecisaMfa -> _estado.value = EstadoSessao.PedeMfa(r.fatorId, r.parcial)
                    is ResultadoEntrada.Pronto -> { api.guardar(r.sessao); concluirEntrada(aoFalharSemRede = false) }
                }
            } catch (e: ErroApi) {
                _estado.value = EstadoSessao.Deslogado(Mensagens.de(e))
            }
        }
    }

    fun confirmarCodigo(codigoBruto: String) {
        val atual = _estado.value as? EstadoSessao.PedeMfa ?: return
        val codigo = codigoBruto.filter { !it.isWhitespace() }
        if (!Validacao.codigoTotp(codigo)) { _estado.value = atual.copy(erro = Mensagens.CODIGO_FORMATO); return }
        _estado.value = atual.copy(ocupado = true, erro = null)
        viewModelScope.launch {
            try {
                api.guardar(api.verificarMfa(atual.fatorId, codigo, atual.parcial))
                concluirEntrada(aoFalharSemRede = false)
            } catch (e: ErroApi) {
                _estado.update { (it as? EstadoSessao.PedeMfa)?.copy(ocupado = false, erro = Mensagens.de(e)) ?: it }
            }
        }
    }

    fun cancelarMfa() { _estado.value = EstadoSessao.Deslogado() }

    fun abrirRecuperacao(usuarioDigitado: String = "") {
        _estado.value = EstadoSessao.RecuperarSenha(usuario = "")
    }

    fun voltarAoLogin() { _estado.value = EstadoSessao.Deslogado() }

    /**
     * "Ainda não tem o código?": avisa o administrador. O servidor responde igual para qualquer @usuário (quem é membro
     * não é revelado); só falha de rede aparece. Limites e pedido repetido são do banco.
     */
    fun pedirLiberacao(usuarioBruto: String) {
        val atual = _estado.value as? EstadoSessao.RecuperarSenha ?: return
        if (atual.ocupado) return
        val usuario = usuarioBruto.trim().removePrefix("@").lowercase().take(31)
        if (!Validacao.usuario(usuario)) { _estado.value = atual.copy(usuario = usuario, erro = Mensagens.RECUPERACAO_USUARIO, pedidoEnviado = false); return }
        _estado.value = atual.copy(usuario = usuario, ocupado = true, erro = null, pedidoEnviado = false)
        viewModelScope.launch {
            try {
                api.pedirLiberacaoSenha(usuario)
                _estado.update { (it as? EstadoSessao.RecuperarSenha)?.copy(ocupado = false, pedidoEnviado = true) ?: it }
            } catch (e: ErroApi) {
                _estado.update { (it as? EstadoSessao.RecuperarSenha)?.copy(ocupado = false, erro = Mensagens.de(e)) ?: it }
            }
        }
    }

    /**
     * Sem e-mail: o admin libera um código de 6 dígitos (uso único, 30 min) e o membro informa @usuário, código e a senha
     * nova. O servidor decide tudo; resposta única para código errado, vencido ou usuário inexistente.
     */
    fun redefinirSenha(usuarioBruto: String, codigoBruto: String, nova: String, repita: String) {
        val atual = _estado.value as? EstadoSessao.RecuperarSenha ?: return
        if (atual.ocupado) return
        val usuario = usuarioBruto.trim().removePrefix("@").lowercase().take(31)
        val codigo = codigoBruto.filter { !it.isWhitespace() }
        if (!Validacao.usuario(usuario)) { _estado.value = atual.copy(usuario = usuario, erro = Mensagens.RECUPERACAO_USUARIO); return }
        if (!Validacao.codigoTotp(codigo)) { _estado.value = atual.copy(usuario = usuario, erro = Mensagens.RECUPERACAO_CODIGO_FORMATO); return }
        if (!Validacao.senhaNova(nova)) { _estado.value = atual.copy(usuario = usuario, erro = Mensagens.SENHA_CURTA); return }
        if (nova != repita) { _estado.value = atual.copy(usuario = usuario, erro = Mensagens.SENHAS_DIFERENTES); return }
        _estado.value = atual.copy(usuario = usuario, ocupado = true, erro = null)
        viewModelScope.launch {
            try {
                api.redefinirSenhaComCodigo(usuario, codigo, nova)
                _estado.value = EstadoSessao.Deslogado(aviso = Mensagens.SENHA_ALTERADA)
            } catch (e: ErroApi) {
                val msg = when {
                    e.codigo == "senha_fraca" -> Mensagens.SENHA_FRACA
                    e.tipo == ErroApi.Tipo.CODIGO_INVALIDO -> Mensagens.RECUPERACAO_CODIGO
                    else -> Mensagens.de(e)
                }
                _estado.update { (it as? EstadoSessao.RecuperarSenha)?.copy(ocupado = false, erro = msg) ?: it }
            }
        }
    }

    fun sair() {
        viewModelScope.launch {
            encerrar()
            _estado.value = EstadoSessao.Deslogado()
        }
    }

    /** Toda saída da conta apaga também a cópia local (SQLite): nada da conta fica no aparelho. */
    private suspend fun encerrar() {
        aoEncerrar()
        try { antesDeSair() } catch (_: Exception) { }
        api.sair()
        cache?.limparTudo()
        aoEncerrar()
    }

    /** O banco manda: perfil precisa estar ativo, e administrador só entra com 2FA (aal2). */
    private suspend fun concluirEntrada(aoFalharSemRede: Boolean) {
        try {
            val perfil = api.perfil()
            val aal = api.sessaoAtual?.let { Jwt.nivelAal(it.acesso) }
            when {
                !perfil.ativo -> recusar(Mensagens.INDISPONIVEL)
                perfil.admin && aal != "aal2" -> recusar(Mensagens.ADMIN_SEM_2FA)
                else -> {
                    cache?.gravarPerfil(perfil.id, perfil, agoraMs())
                    _estado.value = EstadoSessao.Logado(perfil)
                }
            }
        } catch (e: ErroApi) {
            when {
                e.tipo == ErroApi.Tipo.SEM_REDE && aoFalharSemRede -> entrarOffline()
                e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA -> { encerrar(); _estado.value = EstadoSessao.Deslogado(Mensagens.EXPIRADA) }
                e.tipo == ErroApi.Tipo.SEM_PERMISSAO -> recusar(Mensagens.INDISPONIVEL)
                else -> { encerrar(); _estado.value = EstadoSessao.Deslogado(Mensagens.de(e)) }
            }
        }
    }

    /**
     * Sem internet ao abrir o app: se esta conta já foi validada neste aparelho (perfil salvo, ativo e, para
     * administrador, com sessão aal2), abre com a cópia local. Senão, tela "Sem conexão".
     * Nada é liberado que o servidor não tenha liberado antes; ao voltar a rede, o servidor confere de novo.
     */
    private fun entrarOffline() {
        val s = api.sessaoAtual
        val perfil = s?.let { cache?.lerPerfil(it.usuarioId, agoraMs()) }
        val aal = s?.let { Jwt.nivelAal(it.acesso) }
        _estado.value = when {
            perfil == null || !perfil.ativo -> EstadoSessao.SemConexao()
            perfil.admin && aal != "aal2" -> EstadoSessao.SemConexao()
            else -> EstadoSessao.Logado(perfil)
        }
    }

    private suspend fun recusar(mensagem: String) {
        encerrar()
        _estado.value = EstadoSessao.Deslogado(mensagem)
    }

    fun tentarDeNovo() {
        _estado.value = EstadoSessao.SemConexao(tentando = true)
        viewModelScope.launch { concluirEntrada(aoFalharSemRede = true) }
    }
}
