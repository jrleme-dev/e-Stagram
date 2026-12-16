-- Fatia 7 (Instants), parte 1: valores novos de enum. Ficam numa migration própria porque um valor de enum
-- recém-criado só pode ser usado depois de confirmada a transação que o criou.
alter type public.tipo_notificacao add value if not exists 'instant';
alter type public.tipo_notificacao add value if not exists 'reacao_instant';
alter type public.alvo_denuncia add value if not exists 'instant';
