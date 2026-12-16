-- Corrige a validação de reação: private.reacao_ok(null) devolvia nulo (e "not nulo" não barra), então reagir_post/
-- reagir_comentario com reação nula só falhavam na restrição NOT NULL, com mensagem interna em vez de reacao_invalida.
-- Achado dos testes SQL de 16/12/2026. Mesma assinatura: as permissões (nenhuma para public/anon/authenticated) seguem.
create or replace function private.reacao_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo'), false);
$$;
