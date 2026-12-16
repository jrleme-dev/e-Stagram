-- Fatia 7, correção: a política de INSERT em storage.objects consultava a própria tabela (recursão infinita de RLS,
-- o mesmo problema do ticket 03). A cota de envios por hora passa para uma função security definer.
create function private.cota_envio_instants_ok(p_uid uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 30
    from storage.objects o
   where o.bucket_id = 'instants' and o.owner_id = p_uid::text and o.created_at > now() - interval '1 hour';
$$;
revoke execute on function private.cota_envio_instants_ok(uuid) from public, anon;
grant execute on function private.cota_envio_instants_ok(uuid) to authenticated;

alter policy instants_storage_insert on storage.objects
  with check (
    bucket_id = 'instants'
    and (select private.membro_ativo())
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
    and (select private.cota_envio_instants_ok((select auth.uid())))
  );
