-- Som da figurinha (ticket 29; decisões do dono em 16/12/2026): clipe de até 3 s, tocado só ao toque, um por figurinha.
-- Identidade da figurinha na biblioteca comum = SHA-256 da imagem (sem som) ou SHA-256("<imagem>:<som>") (com som):
-- a mesma imagem pode existir muda e com sons diferentes, e cada combinação é guardada uma única vez.
-- Arquivos: figurinhas/<imagem>.webp e figurinhas/som/<som>.<ogg|webm|m4a|mp3> (até 40 KB). A duração de 3 s é imposta
-- pelo gravador dos clientes; o teto de 40 KB limita o abuso (clipe maior é recusado).

drop policy figurinhas_storage_select on storage.objects;
drop policy figurinhas_storage_insert on storage.objects;
drop policy figurinhas_storage_delete on storage.objects;

alter table public.figurinha drop column path;
alter table public.figurinha add column imagem_hash text;
update public.figurinha set imagem_hash = hash;
alter table public.figurinha alter column imagem_hash set not null;
alter table public.figurinha add constraint figurinha_imagem_hash_ok check (imagem_hash ~ '^[0-9a-f]{64}$');
alter table public.figurinha add column som_hash text check (som_hash is null or som_hash ~ '^[0-9a-f]{64}$');
alter table public.figurinha add column som_ext text check (som_ext is null or som_ext in ('ogg', 'webm', 'm4a', 'mp3'));
alter table public.figurinha add constraint figurinha_som_ok check ((som_hash is null) = (som_ext is null));
alter table public.figurinha add column path text generated always as (imagem_hash || '.webp') stored;
alter table public.figurinha add column som_path text generated always as (
  case when som_hash is null then null else 'som/' || som_hash || '.' || som_ext end) stored;
create index figurinha_imagem_idx on public.figurinha (imagem_hash);

update storage.buckets set allowed_mime_types = array['image/webp', 'audio/ogg', 'audio/webm', 'audio/mp4', 'audio/mpeg']
 where id = 'figurinhas';

create policy figurinhas_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and (name ~ '^[0-9a-f]{64}\.webp$' or name ~ '^som/[0-9a-f]{64}\.(ogg|webm|m4a|mp3)$')
    and (select count(*) from storage.objects o
          where o.bucket_id = 'figurinhas' and o.owner_id = (select auth.uid())::text
            and o.created_at > now() - interval '1 hour') < 20
  );

create policy figurinhas_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and exists (select 1 from public.figurinha f where (f.path = name or f.som_path = name) and f.removido_em is null)
  );

create policy figurinhas_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'figurinhas'
    and owner_id = (select auth.uid())::text
    and not exists (select 1 from public.figurinha f where f.path = name or f.som_path = name)
  );

-- Chave de identidade (o que é único na biblioteca).
create function private.chave_figurinha(p_imagem text, p_som text) returns text
language sql immutable set search_path = '' as $$
  select case when p_som is null then p_imagem else encode(sha256(convert_to(p_imagem || ':' || p_som, 'UTF8')), 'hex') end;
$$;
revoke all on function private.chave_figurinha(text, text) from public, anon, authenticated;

drop function public.figurinha_por_hash(text);
create function public.figurinha_por_hash(p_hash text, p_som_hash text default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_f public.figurinha;
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or (p_som_hash is not null and p_som_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'figurinha_invalida';
  end if;
  select * into v_f from public.figurinha where hash = private.chave_figurinha(p_hash, p_som_hash);
  if not found then return null; end if;
  if v_f.removido_em is not null then raise exception 'figurinha_indisponivel'; end if;
  return v_f.id;
end;
$$;

drop function public.registrar_figurinha(text, boolean);
create function public.registrar_figurinha(p_hash text, p_animada boolean, p_som_hash text default null, p_som_ext text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_f public.figurinha; v_bytes bigint; v_som_bytes bigint; v_id uuid; v_max bigint; v_chave text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_animada is null
     or (p_som_hash is null) <> (p_som_ext is null)
     or (p_som_hash is not null and (p_som_hash !~ '^[0-9a-f]{64}$' or p_som_ext not in ('ogg', 'webm', 'm4a', 'mp3'))) then
    raise exception 'figurinha_invalida';
  end if;
  v_chave := private.chave_figurinha(p_hash, p_som_hash);
  select * into v_f from public.figurinha where hash = v_chave;
  if found then
    if v_f.removido_em is not null then raise exception 'figurinha_indisponivel'; end if;
    return v_f.id;
  end if;
  if not private.consumir_limite('figurinha_criar', 20, 86400) then
    raise exception 'limite_figurinhas';
  end if;
  if (select count(*) from public.figurinha where criador_id = v_uid) >= 30 then
    raise exception 'limite_figurinhas';
  end if;
  select coalesce((o.metadata ->> 'size')::bigint, 0) into v_bytes
    from storage.objects o where o.bucket_id = 'figurinhas' and o.name = p_hash || '.webp';
  v_max := case when p_animada then 512000 else 102400 end;
  if v_bytes is null or v_bytes < 1 or v_bytes > v_max then
    raise exception 'figurinha_invalida';
  end if;
  if p_som_hash is not null then
    select coalesce((o.metadata ->> 'size')::bigint, 0) into v_som_bytes
      from storage.objects o where o.bucket_id = 'figurinhas' and o.name = 'som/' || p_som_hash || '.' || p_som_ext;
    if v_som_bytes is null or v_som_bytes < 1 or v_som_bytes > 40960 then
      raise exception 'figurinha_invalida';
    end if;
  end if;
  insert into public.figurinha (hash, imagem_hash, som_hash, som_ext, animada, bytes, criador_id)
  values (v_chave, p_hash, p_som_hash, p_som_ext, p_animada, v_bytes::integer, v_uid)
  on conflict (hash) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.figurinha where hash = v_chave and removido_em is null;
    if v_id is null then raise exception 'figurinha_indisponivel'; end if;
  end if;
  return v_id;
end;
$$;

drop function public.listar_figurinhas(boolean, timestamptz, uuid, integer);
create function public.listar_figurinhas(
  p_minhas boolean default false, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 30
)
returns table (id uuid, path text, animada boolean, minha boolean, criado_em timestamptz, som_path text)
language sql stable security invoker set search_path = '' as $$
  select f.id, f.path, f.animada, f.criador_id = (select auth.uid()), f.criado_em, f.som_path
    from public.figurinha f
   where (not coalesce(p_minhas, false) or f.criador_id = (select auth.uid()))
     and (p_cursor_em is null or (f.criado_em, f.id) < (p_cursor_em, p_cursor_id))
   order by f.criado_em desc, f.id desc
   limit greatest(1, least(coalesce(p_limite, 30), 50));
$$;

drop function public.listar_comentarios(uuid, timestamptz, uuid, integer);
create function public.listar_comentarios(
  p_post_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer,
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean, figurinha_som_path text)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()),
         (select count(*)::integer from public.comentario r where r.resposta_a = c.id and r.removido_em is null),
         c.figurinha_id, f.path, f.animada, f.som_path
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
    left join public.figurinha f on f.id = c.figurinha_id
   where c.post_id = p_post_id and c.removido_em is null and c.resposta_a is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

drop function public.listar_respostas(uuid, timestamptz, uuid, integer);
create function public.listar_respostas(
  p_comentario_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer,
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean, figurinha_som_path text)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()), 0,
         c.figurinha_id, f.path, f.animada, f.som_path
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
    left join public.figurinha f on f.id = c.figurinha_id
   where c.resposta_a = p_comentario_id and c.removido_em is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

revoke all on function public.figurinha_por_hash(text, text), public.registrar_figurinha(text, boolean, text, text),
  public.listar_figurinhas(boolean, timestamptz, uuid, integer), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.figurinha_por_hash(text, text), public.registrar_figurinha(text, boolean, text, text),
  public.listar_figurinhas(boolean, timestamptz, uuid, integer), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) to authenticated;
