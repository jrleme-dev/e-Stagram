-- Respostas a comentários: novo tipo de notificação (em migration própria, pois o valor novo do enum só vale depois do commit).
alter type public.tipo_notificacao add value if not exists 'resposta';
