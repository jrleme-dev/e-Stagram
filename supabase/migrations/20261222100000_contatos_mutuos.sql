-- Nova conversa: lista de quem a pessoa segue e também a segue (seguimento mútuo), sem bloqueio e com conta ativa.
-- Só leitura. A regra é a mesma de private.sao_mutuos (usada por iniciar_conversa); o cliente não decide nada.

create function public.listar_contatos_mutuos(p_busca text default null, p_limite integer default 50)
returns table (perfil_id uuid, usuario text, nome text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_termo text := lower(btrim(left(coalesce(p_busca, ''), 80)));
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return query
  select p.id, p.usuario::text, p.nome
    from public.seguidor a
    join public.seguidor b on b.seguidor_id = a.seguido_id and b.seguido_id = a.seguidor_id
    join public.perfil p on p.id = a.seguido_id and p.status = 'ativo'
   where a.seguidor_id = v_uid
     and p.id <> v_uid
     and not private.bloqueados(v_uid, p.id)
     and (v_termo = '' or strpos(lower(p.nome), v_termo) > 0 or strpos(lower(p.usuario::text), v_termo) > 0)
   order by lower(p.nome), p.id
   limit greatest(1, least(coalesce(p_limite, 50), 100));
end;
$$;

revoke all on function public.listar_contatos_mutuos(text, integer) from public, anon, authenticated;
grant execute on function public.listar_contatos_mutuos(text, integer) to authenticated;
