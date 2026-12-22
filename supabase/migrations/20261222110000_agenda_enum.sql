-- Ticket 49a (Agenda Diária): novo tipo de aviso no sino. Fica em arquivo à parte porque um valor novo de enum
-- só pode ser usado depois que a transação que o criou termina (mesmo padrão de instants_enums e mensagens_enum).
alter type public.tipo_notificacao add value if not exists 'agenda';
