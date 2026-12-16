-- Índice da chave em_resposta_a (aviso do advisor de performance). NÃO aplicada ainda em produção (aguarda o dono).
create index if not exists comentario_em_resposta_a_idx on public.comentario (em_resposta_a) where em_resposta_a is not null;
