-- Ticket 50 (Eventos): novo tipo de aviso no sino. Fica em migration separada porque o valor novo de enum só pode ser
-- usado depois de confirmado (a migration principal usa o valor em funções e em texto).
alter type public.tipo_notificacao add value if not exists 'evento';
