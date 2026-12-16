-- Corrige: "ainda não consigo criar uma figurinha" (upload no bucket figurinhas continuava devolvendo 400 após o ticket 30).
-- Causa real (reproduzida com INSERT simulado e revertido): ERRO 42P17 "infinite recursion detected in policy for relation objects".
-- figurinhas_storage_insert contava os envios da última hora com um SELECT direto em storage.objects DENTRO da própria
-- policy; o Postgres recusa a recursão. Os outros buckets (posts, avatares, instants) já evitam isso com uma função
-- security definer de cota; a figurinha era a única que não seguia o padrão.
-- Correção: mesma regra (máx. 20 arquivos por hora por pessoa), agora em private.cota_envio_figurinhas_ok.

create or replace function private.cota_envio_figurinhas_ok(p_uid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) < 20
    from storage.objects o
   where o.bucket_id = 'figurinhas'
     and o.owner_id = p_uid::text
     and o.created_at > now() - interval '1 hour';
$$;
revoke execute on function private.cota_envio_figurinhas_ok(uuid) from public, anon;
grant execute on function private.cota_envio_figurinhas_ok(uuid) to authenticated;

drop policy figurinhas_storage_insert on storage.objects;
create policy figurinhas_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and (name ~ '^[0-9a-f]{64}\.webp$' or name ~ '^som/[0-9a-f]{64}\.(ogg|webm|m4a|mp3)$')
    and (select private.cota_envio_figurinhas_ok((select auth.uid())))
  );
