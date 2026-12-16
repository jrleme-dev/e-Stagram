-- Fatia 12, correção: sugerir_mencoes grava o contador de limite, então não pode ser STABLE
-- (o PostgREST executaria em transação somente leitura e a chamada falharia).
create or replace function public.sugerir_mencoes(p_q text default '')
returns table (usuario text, nome text, eu_sigo boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare v_q text := lower(btrim(coalesce(p_q, '')));
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('sugerir_mencoes', 120) then raise exception 'limite_acoes'; end if;
  if v_q !~ '^[a-z0-9_.]{0,30}$' then return; end if;
  return query
    select p.usuario, p.nome,
           exists (select 1 from public.seguidor s where s.seguidor_id = auth.uid() and s.seguido_id = p.id) as eu_sigo
      from public.perfil p
     where p.status = 'ativo' and p.id <> auth.uid()
       and p.usuario like replace(replace(v_q, '_', '\_'), '%', '\%') || '%'
     order by 3 desc, p.usuario
     limit 8;
end;
$$;
