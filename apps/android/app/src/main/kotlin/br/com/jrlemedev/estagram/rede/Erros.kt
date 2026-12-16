package br.com.jrlemedev.estagram.rede

/**
 * Erro de rede ou de API já traduzido para algo que a tela pode mostrar.
 * Nunca carrega texto vindo do servidor: a mensagem da tela é sempre uma frase fixa nossa.
 */
class ErroApi(val tipo: Tipo, val codigo: String? = null) : Exception(tipo.name) {
    enum class Tipo {
        SEM_REDE,
        CREDENCIAIS,
        CODIGO_INVALIDO,
        LIMITE,
        SESSAO_EXPIRADA,
        SEM_PERMISSAO,
        RESPOSTA_INVALIDA,
        SERVIDOR,
    }
}
