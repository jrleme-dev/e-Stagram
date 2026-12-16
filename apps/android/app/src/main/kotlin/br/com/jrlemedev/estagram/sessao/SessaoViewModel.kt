package br.com.jrlemedev.estagram.sessao

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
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
    data class Deslogado(val erro: String? = null, val ocupado: Boolean = false) : EstadoSessao
    data class PedeMfa(val fatorId: String, val parcial: Sessao, val erro: String? = null, val ocupado: Boolean = false) : EstadoSessao
    data class Logado(val perfil: PerfilApp) : EstadoSessao
}

object Mensagens {
    const val CREDENCIAIS = "E-mail ou senha incorretos."
    const val CODIGO = "Código inválido ou expirado. Confira o relógio do aparelho."
    const val LIMITE = "Muitas tentativas. Aguarde um minuto e tente de novo."
    const val SEM_REDE = "Sem conexão. Verifique a internet e tente de novo."
    const val GENERICO = "Não foi possível concluir. Tente novamente."
    const val EXPIRADA = "Sua sessão expirou. Entre de novo."
    const val INDISPONIVEL = "Esta conta não está disponível."
    const val ADMIN_SEM_2FA = "Administradores precisam do 2FA ativo. Configure na versão web e entre de novo."
    const val EMAIL_INVALIDO = "Digite um e-mail válido."
    const val SENHA_VAZIA = "Digite a senha."
    const val CODIGO_FORMATO = "Digite os 6 dígitos do aplicativo."

    fun de(e: ErroApi) = when (e.tipo) {
        ErroApi.Tipo.CREDENCIAIS -> CREDENCIAIS
        ErroApi.Tipo.CODIGO_INVALIDO -> CODIGO
        ErroApi.Tipo.LIMITE -> LIMITE
        ErroApi.Tipo.SEM_REDE -> SEM_REDE
        ErroApi.Tipo.SESSAO_EXPIRADA -> EXPIRADA
        else -> GENERICO
    }
}

object Validacao {
    private val EMAIL = Regex("^[^\\s@]{1,64}@[^\\s@]{1,255}\\.[^\\s@]{2,}$")
    fun email(v: String) = v.length <= 254 && EMAIL.matches(v)
    fun senha(v: String) = v.isNotEmpty() && v.length <= 200
    fun codigoTotp(v: String) = v.length == 6 && v.all { it in '0'..'9' }
    fun normalizarEmail(v: String) = v.trim().lowercase()
}

class SessaoViewModel(private val api: SupabaseApi) : ViewModel() {
    private val _estado = MutableStateFlow<EstadoSessao>(EstadoSessao.Iniciando)
    val estado: StateFlow<EstadoSessao> = _estado.asStateFlow()

    init { iniciar() }

    fun iniciar() {
        if (api.sessaoAtual == null) { _estado.value = EstadoSessao.Deslogado(); return }
        _estado.value = EstadoSessao.Iniciando
        viewModelScope.launch { concluirEntrada(aoFalharSemRede = true) }
    }

    fun entrar(emailBruto: String, senha: String) {
        val email = Validacao.normalizarEmail(emailBruto)
        if (!Validacao.email(email)) { _estado.value = EstadoSessao.Deslogado(Mensagens.EMAIL_INVALIDO); return }
        if (!Validacao.senha(senha)) { _estado.value = EstadoSessao.Deslogado(Mensagens.SENHA_VAZIA); return }
        _estado.value = EstadoSessao.Deslogado(ocupado = true)
        viewModelScope.launch {
            try {
                when (val r = api.entrar(email, senha)) {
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

    fun sair() {
        viewModelScope.launch {
            api.sair()
            _estado.value = EstadoSessao.Deslogado()
        }
    }

    /** O banco manda: perfil precisa estar ativo, e administrador só entra com 2FA (aal2). */
    private suspend fun concluirEntrada(aoFalharSemRede: Boolean) {
        try {
            val perfil = api.perfil()
            val aal = api.sessaoAtual?.let { Jwt.nivelAal(it.acesso) }
            when {
                !perfil.ativo -> recusar(Mensagens.INDISPONIVEL)
                perfil.admin && aal != "aal2" -> recusar(Mensagens.ADMIN_SEM_2FA)
                else -> _estado.value = EstadoSessao.Logado(perfil)
            }
        } catch (e: ErroApi) {
            when {
                e.tipo == ErroApi.Tipo.SEM_REDE && aoFalharSemRede -> _estado.value = EstadoSessao.SemConexao()
                e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA -> { api.sair(); _estado.value = EstadoSessao.Deslogado(Mensagens.EXPIRADA) }
                e.tipo == ErroApi.Tipo.SEM_PERMISSAO -> recusar(Mensagens.INDISPONIVEL)
                else -> { api.sair(); _estado.value = EstadoSessao.Deslogado(Mensagens.de(e)) }
            }
        }
    }

    private suspend fun recusar(mensagem: String) {
        api.sair()
        _estado.value = EstadoSessao.Deslogado(mensagem)
    }

    fun tentarDeNovo() {
        _estado.value = EstadoSessao.SemConexao(tentando = true)
        viewModelScope.launch { concluirEntrada(aoFalharSemRede = true) }
    }
}
