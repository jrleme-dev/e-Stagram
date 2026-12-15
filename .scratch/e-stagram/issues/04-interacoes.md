# 04 — Interações
Depende de: 03.
## Escopo
- Tabelas `seguidor`, `curtida`, `comentario`, `notificacao` com RLS; contadores em colunas atualizadas por trigger.
- Seguir unilateral; curtir post; comentar em um nível (até 500 caracteres, limite de 10 por minuto no banco).
- Notificações dentro do app (novo seguidor, curtida agrupada por post, comentário, avisos de moderação) via Realtime; "marcar tudo como lido"; apagar após 90 dias.
- Diretório de membros com busca por nome e @usuario.
## Pronto quando
- Testes SQL de RLS, triggers e limites; contadores consistentes sob concorrência.

## Status
Concluída (aguarda commit do dono para a limpeza de dados de teste no DEV).
- Realtime substituído por consulta a cada 60 s (ver `seguranca.md`, fatia 4): a sessão é cookie HttpOnly e não há cliente Supabase no navegador.
- Feito além do escopo: listas de seguidores/seguindo (`/u/[usuario]/seguidores` e `/seguindo`).
- Não feito (fica para a fatia 5): denunciar comentário.
