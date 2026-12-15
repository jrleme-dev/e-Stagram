-- Correção do ticket 03: a política de INSERT em storage.objects consultava a própria tabela
-- (recursão infinita de RLS). A cota de envios por hora passa para uma função security definer.
create or replace function private.cota_envio_posts_ok(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < 120
    from storage.objects o
   where o.bucket_id = 'posts'
     and o.owner_id = p_uid::text
     and o.created_at > now() - interval '1 hour';
$$;

revoke execute on function private.cota_envio_posts_ok(uuid) from public, anon;
grant execute on function private.cota_envio_posts_ok(uuid) to authenticated;

drop policy posts_storage_insert on storage.objects;
create policy posts_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'posts'
    and (select private.membro_ativo())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.cota_envio_posts_ok((select auth.uid())))
  );
