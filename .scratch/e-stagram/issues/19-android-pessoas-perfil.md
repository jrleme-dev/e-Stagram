# 19 — Android: pessoas e perfil

## Escopo
- Aba Pessoas: diretório com busca por nome ou @usuario, paginado por cursor, seguir/deixar de seguir com resposta imediata e reversão na falha.
- Perfil de qualquer pessoa: dados, bio, seguidores/seguindo, botão seguir e os posts dela (mesmas ações do feed: curtir, comentar, editar, excluir, denunciar).
- Listas de seguidores e de quem a pessoa segue.
- Aba Perfil passa a mostrar o próprio perfil (com Ajuda e Desconectar). Edição de perfil/foto/2FA fica na fatia de Configurações.
- Toque no @usuario de um post abre o perfil do autor.

## Banco
Sem migration nova: usa `buscar_pessoas`, `listar_seguidores`, `feed_posts` (aba `perfil`), `seguir`, `deixar_de_seguir` e leitura de `perfil`/`seguidor` com RLS.

## Pronto quando
- lint e testes de unidade passam (93).
- Dono confere em aparelho: ver `docs/ANDROID-TESTES-PENDENTES.md`.
