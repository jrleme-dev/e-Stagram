# 37 — Botão flutuante de sugestões e problemas (tickets)

Aprovado pelo dono. Botão fixo em todas as telas do app (menos login e manutenção) abre um diálogo: tipo (sugestão ou problema), título e descrição. A página atual vai junto, só o caminho, sem query.

- Banco: `public.ticket` (RLS ligada, sem política, sem acesso direto), `abrir_ticket`, `meus_tickets`, `admin_listar_tickets`, `admin_atualizar_ticket`. Migration `20261216270000_tickets_feedback.sql`. Testes: `supabase/tests/tickets.test.sql`.
- Web: `features/feedback/` (diálogo, ações, validação), `/sugestoes` (meus avisos e a resposta do admin), `/admin/tickets` (filtro por situação, mudar situação e responder), link "Tickets" na navegação admin, rótulo `ticket_atualizado` na auditoria.
- Limites: 5 por hora e no máximo 20 abertos por pessoa. Título 3–100, descrição 10–2000, nota 500.
- Android: não incluído (próxima fatia).
