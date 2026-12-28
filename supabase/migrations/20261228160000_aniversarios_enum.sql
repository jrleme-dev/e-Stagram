-- Ticket 69: valor novo do enum de notificações (precisa estar commitado antes da migration que o usa).
alter type public.tipo_notificacao add value if not exists 'aniversario';
