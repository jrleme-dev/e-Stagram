# 23 — Responder a um comentário
Pedido do dono em 16/12/2026 (antes fora da v1: "comentário encadeado"; agora aprovado, em **um nível visível**).
- Banco: `comentario.resposta_a` (raiz, `on delete cascade`); `comentar(..., p_resposta_a default null)`; `listar_comentarios` só de primeiro nível com `respostas`; `listar_respostas`; notificação `resposta`; remover o comentário remove as respostas. Testes: `supabase/tests/respostas_comentario.test.sql`.
- Android: Responder, lista recuada, abrir/ocultar, notificação. Web: só entende a notificação nova (tela de respostas na web fica para um ticket próprio: hoje as respostas feitas no app **não aparecem** na web).
- Status: migrations escritas, **não aplicadas** (dev inacessível nesta sessão; produção só com ordem expressa do dono). Depois de aplicar no dev: rodar o teste SQL, `get_advisors`, e só então produção.
