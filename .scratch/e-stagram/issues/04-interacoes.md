# 04 — Interações
Depende de: 03.
## Escopo
- Tabelas `seguidor`, `curtida`, `comentario`, `notificacao` com RLS; contadores em colunas atualizadas por trigger.
- Seguir unilateral; curtir post; comentar em um nível (até 500 caracteres, limite de 10 por minuto no banco).
- Notificações dentro do app (novo seguidor, curtida agrupada por post, comentário, avisos de moderação) via Realtime; "marcar tudo como lido"; apagar após 90 dias.
- Diretório de membros com busca por nome e @usuario.
## Pronto quando
- Testes SQL de RLS, triggers e limites; contadores consistentes sob concorrência.
