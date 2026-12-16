-- Fatia 5, correção: o admin só lista (e, pelo app, só apaga) os arquivos de uma conta já desativada.
-- Protege contra remover do Storage os arquivos de um membro ativo. O titular continua listando os próprios
-- arquivos depois de pedir a exclusão.
create or replace function public.listar_arquivos_membro(p_perfil uuid) returns setof text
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
  select o.name from storage.objects o
   where o.bucket_id = 'posts' and (storage.foldername(o.name))[1] = p_perfil::text
   order by o.name limit 1000;
end;
$$;
