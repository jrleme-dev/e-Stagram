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
