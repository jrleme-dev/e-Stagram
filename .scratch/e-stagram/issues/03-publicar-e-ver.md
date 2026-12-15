# 03 — Publicar e ver
Depende de: 02.
## Escopo
- Tabelas `post`, `post_imagem` com RLS; bucket privado com URLs assinadas.
- Post de até 280 caracteres com até 4 imagens (JPEG, PNG, WebP; lado máx. 1600 px; ~5 MB; EXIF removido; texto alternativo opcional).
- Feed "Seguindo" e "Geral", cronológicos, paginação por cursor (`created_at`, `id`), aviso "ver novos posts".
- Edição do texto por 30 min com marca "editado"; exclusão lógica; limite de 30 posts por hora no banco.
- Perfil público com os posts da pessoa.
## Pronto quando
- Testes SQL de RLS e do limite; E2E de postar; estados vazio, carregamento, erro e offline (último feed em cache).

## Status (15/12/2026): concluída, com ressalvas
- [x] Banco: `post`, `post_imagem`, `seguidor`, bucket privado `posts`, RPCs de publicar/editar/remover/seguir, `feed_posts`/`posts_novos`, RLS e testes SQL (`supabase/tests/posts.test.sql`, TESTES_OK).
- [x] Feed autenticado (`/feed`, abas Seguindo e Geral, 20 por página por cursor, "Ver mais", "Ver novos posts" por consulta a cada 60 s, aba lembrada por cookie).
- [x] Publicar (`/publicar`): contador por pontos de código, até 4 imagens, texto alternativo, reduz no navegador e reencoda no servidor (sharp; EXIF removido).
- [x] Perfil (`/u/@usuario`, `/perfil` leva ao próprio), seguir e deixar de seguir, detalhe do post (`/post/[id]`), editar (30 min, marca "editado") e excluir com confirmação.
- [x] Estados vazio, carregamento (esqueleto) e erro; 404 neutro em português.
- [x] E2E 11/11 contra o Supabase dev (cadastro, sessão, feed, publicar, axe WCAG 2.2 AA em `/feed`, `/publicar` e `/perfil`, seguir, detalhe, editar e excluir). Repetível com `E2E_SENHA` fixa e `E2E_JA_CADASTRADO=1`.
- [ ] Offline com último feed em cache: fica para a fatia 6 (PWA).
- [ ] Foto de perfil, edição de bio/cargo/setor e 2FA opcional do membro: tela de configurações (fatia 5/6). `atualizar_perfil` já existe no banco.
- [ ] Listas de seguidores/seguindo e diretório "Pessoas": fatia 4.
