-- Fatia 12 (menções), parte 1: valor novo de enum. Fica numa migration própria porque um valor de enum recém-criado
-- só pode ser usado depois de confirmada a transação que o criou.
alter type public.tipo_notificacao add value if not exists 'mencao';
