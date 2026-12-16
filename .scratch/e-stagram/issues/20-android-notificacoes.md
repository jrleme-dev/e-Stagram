# 20 — Android: notificações

## Escopo
- Aba Notificações: lista paginada (novo seguidor, curtidas agrupadas por post, comentário, menção, avisos da administração, Instants e reações), "Marcar tudo como lido" com resposta imediata e reversão na falha.
- Selo na barra inferior com a contagem de não lidas, atualizada a cada 60 s só com o app visível (sem Realtime, como na web).
- Tocar abre o perfil (seguidor) ou o post (curtida, comentário, menção, aviso), buscando o post por id quando ele não está nas listas carregadas.

## Banco
Sem migration nova: `listar_notificacoes`, `notificacoes_nao_lidas`, `marcar_notificacoes_lidas`, `feed_posts` com `p_post_id`.

## Pronto quando
- lint e testes de unidade passam.
- Dono confere em aparelho: ver `docs/ANDROID-TESTES-PENDENTES.md`.
