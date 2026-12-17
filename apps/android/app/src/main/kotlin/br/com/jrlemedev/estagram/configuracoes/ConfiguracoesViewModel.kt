package br.com.jrlemedev.estagram.configuracoes

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteConfiguracoes
import br.com.jrlemedev.estagram.rede.PerfilEditavel
import br.com.jrlemedev.estagram.rede.Silenciado
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.Validacao
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class EstadoConfiguracoes(
    val perfil: PerfilEditavel? = null,
    /** Bytes da foto atual (só na memória). */
    val foto: ByteArray? = null,
    val silenciados: List<Silenciado> = emptyList(),
    val carregando: Boolean = false,
    val salvando: Boolean = false,
    val trocandoFoto: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
)

/** Regras de tamanho espelham o banco (nome 1–60, bio ≤160, cargo/setor ≤60, usuário 3–30); o banco decide de novo. */
object ValidacaoPerfil {
    private val USUARIO = Regex("^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$")
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")
    /** Setores da empresa oferecidos na escolha (mesma lista da web, `lib/setores.ts`). */
    val SETORES = listOf("DS", "TI", "SUP", "COM", "DP", "DH", "VEN")

    /** `setorAtual`: um valor antigo (texto livre de antes da lista) continua aceito enquanto não for trocado. */
    fun mensagem(nome: String, usuario: String, bio: String, cargo: String, setor: String, setorAtual: String? = null): String? = when {
        setor.trim().isNotEmpty() && setor.trim() !in SETORES && setor.trim() != setorAtual -> "Escolha um setor da lista."
        nome.trim().let { Validacao.pontos(it) !in 1..60 || CONTROLE.containsMatchIn(it) } -> "O nome precisa ter de 1 a 60 caracteres."
        !USUARIO.matches(usuario.trim().lowercase()) || usuario.contains("..") -> "Usuário inválido: use de 3 a 30 letras minúsculas, números, _ ou ponto."
        Validacao.pontos(bio) > 160 || CONTROLE.containsMatchIn(bio.replace("\n", "")) -> "A bio pode ter no máximo 160 caracteres."
        Validacao.pontos(cargo.trim()) > 60 || Validacao.pontos(setor.trim()) > 60 || CONTROLE.containsMatchIn(cargo + setor) -> "Cargo e setor podem ter no máximo 60 caracteres."
        else -> null
    }
}

class ConfiguracoesViewModel(
    private val fonte: FonteConfiguracoes,
    private val processador: ProcessadorImagem,
    private val aoPerfilMudar: (nome: String, usuario: String) -> Unit,
    private val aoSessaoExpirar: () -> Unit,
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoConfiguracoes())
    val estado: StateFlow<EstadoConfiguracoes> = _estado.asStateFlow()

    init { carregar() }

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    fun carregar() {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val p = fonte.meuPerfilEditavel()
                val foto = p.avatarPath?.let { runCatching { fonte.baixarAvatar(it) }.getOrNull() }
                val sil = runCatching { fonte.silenciados() }.getOrDefault(emptyList())
                _estado.update { it.copy(carregando = false, perfil = p, foto = foto, silenciados = sil) }
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    fun salvar(nome: String, usuario: String, bio: String, cargo: String, setor: String) {
        if (_estado.value.salvando) return
        ValidacaoPerfil.mensagem(nome, usuario, bio, cargo, setor, _estado.value.perfil?.setor)?.let { m -> _estado.update { it.copy(aviso = m) }; return }
        val n = nome.trim(); val u = usuario.trim().lowercase(); val b = bio.trim(); val c = cargo.trim(); val s = setor.trim()
        _estado.update { it.copy(salvando = true, aviso = null) }
        viewModelScope.launch {
            try {
                fonte.atualizarPerfil(n, u, b, c, s)
                _estado.update { e ->
                    e.copy(salvando = false, aviso = "Perfil atualizado.",
                        perfil = e.perfil?.copy(nome = n, usuario = u, bio = b, cargo = c.ifEmpty { null }, setor = s.ifEmpty { null }))
                }
                aoPerfilMudar(n, u)
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(salvando = false, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    fun trocarFoto(origem: String) {
        if (_estado.value.trocandoFoto) return
        _estado.update { it.copy(trocandoFoto = true, aviso = null) }
        viewModelScope.launch {
            try {
                val pronta = processador.preparar(origem)
                if (pronta == null) {
                    _estado.update { it.copy(trocandoFoto = false, aviso = "Imagem inválida. Use JPEG, PNG ou WebP.") }
                    return@launch
                }
                fonte.definirAvatar(pronta.bytes)
                val novo = fonte.meuPerfilEditavel()
                val foto = novo.avatarPath?.let { runCatching { fonte.baixarAvatar(it) }.getOrNull() }
                _estado.update { it.copy(trocandoFoto = false, perfil = novo, foto = foto, aviso = "Foto atualizada.") }
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(trocandoFoto = false, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    fun removerFoto() {
        if (_estado.value.trocandoFoto || _estado.value.perfil?.avatarPath == null) return
        _estado.update { it.copy(trocandoFoto = true, aviso = null) }
        viewModelScope.launch {
            try {
                fonte.removerAvatar()
                _estado.update { it.copy(trocandoFoto = false, foto = null, perfil = it.perfil?.copy(avatarPath = null), aviso = "Foto removida.") }
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(trocandoFoto = false, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    fun desilenciar(usuario: String) {
        viewModelScope.launch {
            try {
                fonte.desilenciar(usuario)
                _estado.update { it.copy(silenciados = it.silenciados.filter { s -> s.usuario != usuario }, aviso = "@$usuario não está mais silenciado (vale para os próximos Instants).") }
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            }
        }
    }

    private fun expirou(e: ErroApi) {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
    }
}
