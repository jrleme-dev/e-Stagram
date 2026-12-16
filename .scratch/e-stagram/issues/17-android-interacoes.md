# 17 — Android: curtir, comentar e menu do post

Primeiro bloco de funcionalidades do app depois do preparo para o Play (ticket 16). Segue a especificação; nada novo no banco (usa as funções que a web já usa).

## Escopo
- Curtir/descurtir com atualização otimista e volta ao estado anterior se falhar (guarda contra toque repetido).
- Tela do post com comentários de um nível (até 500 caracteres), paginação, excluir o próprio comentário, denunciar o dos outros.
- Menu do cartão: autor edita (até 30 min) e exclui; os demais denunciam (spam, assédio, conteúdo impróprio, dados pessoais, outro + detalhe até 300).
- Avisos (Snackbar) com mensagens fixas em português; texto do servidor nunca aparece.

## Funções do banco usadas
`curtir`, `descurtir`, `listar_comentarios`, `comentar`, `remover_comentario`, `editar_post`, `remover_post`, `denunciar`.
Limites, janela de edição e contadores continuam no banco; o cliente só espelha para mostrar mensagem.

## Pronto quando
- lint, testes de unidade e compilação passam (65 testes).
- Conferir em aparelho (dono): curtir, abrir post, comentar, excluir, editar, denunciar, voltar com o botão do sistema.
