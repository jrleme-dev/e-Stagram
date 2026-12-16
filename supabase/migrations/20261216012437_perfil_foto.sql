-- Fatia 8: foto de perfil. Bucket privado "avatares" (só WebP, até 200 KB), um arquivo novo a cada troca
-- (<uid>/<uuid>.webp), nome gerado pelo servidor. Qualquer membro ativo lê a foto de quem está ativo (o perfil já é
-- visível ao grupo); só o próprio titular escreve e apaga na própria pasta. A leitura na tela passa por /avatar/<usuario>,
-- que gera uma URL assinada curta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 204800, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = 204800, allowed_mime_types = array['image/webp'];

-- Cota de envios por hora numa função security definer (a política de INSERT não pode consultar storage.objects
-- diretamente: recursão de RLS, como nas fatias 3 e 7).
create function private.cota_envio_avatar_ok(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 10 from storage.objects o
   where o.bucket_id = 'avatares' and o.owner_id = p_uid::text and o.created_at > now() - interval '1 hour';
$$;

-- Lê: a própria pasta, ou a foto que um perfil ATIVO está usando agora.
create function private.avatar_legivel(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo()) and (
    (storage.foldername(p_name))[1] = (select auth.uid())::text
    or exists (select 1 from public.perfil p where p.avatar_path = p_name and p.status = 'ativo')
  );
$$;
revoke execute on function private.cota_envio_avatar_ok(uuid), private.avatar_legivel(text) from public, anon;
grant execute on function private.cota_envio_avatar_ok(uuid), private.avatar_legivel(text) to authenticated;

create policy avatares_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatares'
    and (select private.membro_ativo())
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
    and (select private.cota_envio_avatar_ok((select auth.uid())))
  );
create policy avatares_select on storage.objects for select to authenticated
  using (bucket_id = 'avatares' and (select private.avatar_legivel(name)));
create policy avatares_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Define a foto: o arquivo precisa existir na pasta da própria pessoa. Devolve o caminho antigo para o servidor apagar.
create function public.definir_avatar(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_antigo text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('definir_avatar', 10) then
    raise exception 'limite_acoes';
  end if;
  if p_path is null or p_path !~ ('^' || v_uid::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$') then
    raise exception 'arquivo_invalido';
  end if;
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'avatares' and o.name = p_path
       and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 204800
  ) then
    raise exception 'arquivo_invalido';
  end if;
  select avatar_path into v_antigo from public.perfil where id = v_uid for update;
  update public.perfil set avatar_path = p_path where id = v_uid;
  return v_antigo;
end;
$$;

create function public.remover_avatar() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_antigo text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('definir_avatar', 10) then
    raise exception 'limite_acoes';
  end if;
  select avatar_path into v_antigo from public.perfil where id = v_uid for update;
  update public.perfil set avatar_path = null where id = v_uid;
  return v_antigo;
end;
$$;

revoke all on function public.definir_avatar(text), public.remover_avatar() from public, anon;
grant execute on function public.definir_avatar(text), public.remover_avatar() to authenticated;

-- Exclusão de conta e "apagar membro": a foto entra na lista de arquivos a remover.
create or replace function private.arquivos_do_membro(p_perfil uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from storage.objects o
   where o.bucket_id in ('posts', 'instants', 'avatares') and (storage.foldername(o.name))[1] = p_perfil::text;
$$;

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
   where o.bucket_id in ('posts', 'instants', 'avatares') and (storage.foldername(o.name))[1] = p_perfil::text
   order by o.bucket_id, o.name limit 1000;
end;
$$;

-- Limpeza (só service_role): fotos que nenhum perfil usa mais (troca, remoção, anonimização) depois de 1 h.
create function public.avatares_para_limpar(p_limite integer default 200)
returns table (caminho text)
language sql stable security definer set search_path = '' as $$
  select o.name::text from storage.objects o
   where o.bucket_id = 'avatares' and o.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.perfil p where p.avatar_path = o.name)
   limit greatest(1, least(coalesce(p_limite, 200), 500));
$$;
revoke all on function public.avatares_para_limpar(integer) from public, anon, authenticated;
grant execute on function public.avatares_para_limpar(integer) to service_role;
