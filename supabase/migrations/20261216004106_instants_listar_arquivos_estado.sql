-- Fatia 7, correção: a reescrita de listar_arquivos_membro (agora com os dois baldes) tinha perdido a trava da
-- fatia 5: o admin só lista os arquivos de uma conta já desativada (nunca de membro ativo ou admin).
create or replace function public.listar_arquivos_membro(p_perfil uuid) returns table (balde text, caminho text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.eh_admin() then
    if not exists (select 1 from public.perfil p where p.id = p_perfil and p.papel = 'membro' and p.status = 'desativado') then
      raise exception 'estado_invalido';
    end if;
  elsif not (p_perfil = auth.uid() and private.membro_ativo() and private.exclusao_solicitada(p_perfil)) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
  select o.bucket_id::text, o.name::text from storage.objects o
   where o.bucket_id in ('posts', 'instants') and (storage.foldername(o.name))[1] = p_perfil::text
   order by o.bucket_id, o.name limit 1000;
end;
$$;
