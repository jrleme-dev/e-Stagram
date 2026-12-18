-- Advisors de performance após aplicar o ticket 48a: índices parciais nas chaves estrangeiras sem cobertura.
create index conversa_par_maior_idx on public.conversa (par_maior) where par_maior is not null;
create index mensagem_resposta_a_idx on public.mensagem (resposta_a) where resposta_a is not null;
create index mensagem_recorte_denunciante_idx on public.mensagem_recorte (denunciante_id) where denunciante_id is not null;
