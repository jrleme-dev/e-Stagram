package br.com.jrlemedev.estagram.festivos

import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens

/** Mensagens da aba Temas do administrador (o banco decide; aqui só traduz o código). */
fun Mensagens.deFestivo(e: ErroApi): String = when {
    e.tipo == ErroApi.Tipo.SEM_PERMISSAO || e.codigo == "sem_permissao" -> "Você não tem permissão para isso. A administração exige a verificação em duas etapas."
    e.codigo == "inicio_no_passado" -> "A data de início não pode estar no passado."
    e.codigo == "limite_extras" -> "Já existem 24 datas extras vigentes. Remova alguma antes de criar outra."
    e.codigo == "limite_acoes" -> "Muitas ações em pouco tempo. Aguarde um minuto."
    e.codigo == "dados_invalidos" -> "Dados inválidos: confira o nome (até 40), a saudação (até 60, sem < >), a paleta e o período (até 14 dias)."
    e.codigo == "nao_encontrado" -> "Essa data extra não existe mais. Atualize a tela."
    else -> GENERICO
}
