-- Fatia 3: publicar e ver. Posts, imagens, seguidores, bucket privado, funções e RLS.
-- Regras (spec): texto até 280 pontos de código, até 4 imagens, edição por 30 min, exclusão lógica,
-- 30 posts por hora, feed cronológico por cursor (criado_em, id). O cliente nunca decide permissão nem limite.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.post (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references public.perfil (id) on delete cascade,
  texto text not null default '' check (char_length(texto) <= 280),
  criado_em timestamptz not null default now(),
  editado_em timestamptz,
  removido_em timestamptz,
  removido_por uuid references public.perfil (id) on delete set null
);
alter table public.post enable row level security;
create index post_feed_idx on public.post (criado_em desc, id desc) where removido_em is null;
create index post_autor_idx on public.post (autor_id, criado_em desc, id desc) where removido_em is null;
create index post_autor_limite_idx on public.post (autor_id, criado_em);
create index post_removido_por_idx on public.post (removido_por) where removido_por is not null;

create table public.post_imagem (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post (id) on delete cascade,
  posicao smallint not null check (posicao between 0 and 3),
  arquivo_path text not null unique check (char_length(arquivo_path) between 10 and 200),
  largura integer not null check (largura between 1 and 1600),
  altura integer not null check (altura between 1 and 1600),
  texto_alt text check (texto_alt is null or char_length(texto_alt) between 1 and 200),
  unique (post_id, posicao)
);
alter table public.post_imagem enable row level security;

create table public.seguidor (
  seguidor_id uuid not null references public.perfil (id) on delete cascade,
  seguido_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (seguidor_id, seguido_id),
  check (seguidor_id <> seguido_id)
);
alter table public.seguidor enable row level security;
create index seguidor_seguido_idx on public.seguidor (seguido_id, seguidor_id);

-- ---------------------------------------------------------------------------
-- Funções de escrita (security definer; cada uma valida o chamador)
-- ---------------------------------------------------------------------------
create function private.normalizar_texto_post(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(replace(coalesce(p, ''), E'\r\n', E'\n'), '^\s+|\s+$', '', 'g');
$$;

create function private.texto_post_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- até 280 pontos de código; sem caracteres de controle (exceto quebra de linha e tab)
  select char_length(p) <= 280 and p !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
$$;

create function public.publicar_post(p_id uuid, p_texto text, p_imagens jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_n integer;
  v_i integer := 0;
  v_img jsonb;
  v_path text;
  v_larg integer;
  v_alt integer;
  v_alt_txt text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'post_invalido';
  end if;
  if not private.texto_post_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if p_imagens is null or jsonb_typeof(p_imagens) <> 'array' then
    raise exception 'imagens_invalidas';
  end if;
  v_n := jsonb_array_length(p_imagens);
  if v_n > 4 then
    raise exception 'imagens_invalidas';
  end if;
  if v_texto = '' and v_n = 0 then
    raise exception 'post_vazio';
  end if;

  -- Serializa por autor para o limite não ser furado por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('post:' || v_uid::text, 0));
  if (select count(*) from public.post
       where autor_id = v_uid and criado_em > now() - interval '1 hour') >= 30 then
    raise exception 'limite_posts';
  end if;

  insert into public.post (id, autor_id, texto) values (p_id, v_uid, v_texto);

  for v_img in select value from jsonb_array_elements(p_imagens) loop
    if jsonb_typeof(v_img) <> 'object' then
      raise exception 'imagens_invalidas';
    end if;
    v_path := v_img ->> 'path';
    -- O caminho é <autor>/<post>/<posição>.<ext>: amarra o arquivo ao autor e ao post.
    if v_path is null or v_path !~ ('^' || v_uid::text || '/' || p_id::text || '/' || v_i::text || '\.(webp|jpg)$') then
      raise exception 'imagens_invalidas';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'posts' and o.name = v_path
        and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 5242880
    ) then
      raise exception 'imagens_invalidas';
    end if;
    if (v_img ->> 'largura') !~ '^\d{1,4}$' or (v_img ->> 'altura') !~ '^\d{1,4}$' then
      raise exception 'imagens_invalidas';
    end if;
    v_larg := (v_img ->> 'largura')::integer;
    v_alt := (v_img ->> 'altura')::integer;
    if v_larg not between 1 and 1600 or v_alt not between 1 and 1600 then
      raise exception 'imagens_invalidas';
    end if;
    v_alt_txt := nullif(btrim(coalesce(v_img ->> 'alt', '')), '');
    if v_alt_txt is not null and (char_length(v_alt_txt) > 200 or v_alt_txt ~ '[\x01-\x08\x0b-\x1f\x7f]') then
      raise exception 'imagens_invalidas';
    end if;
    insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura, texto_alt)
    values (p_id, v_i, v_path, v_larg, v_alt, v_alt_txt);
    v_i := v_i + 1;
  end loop;

  return jsonb_build_object('id', p_id);
end;
$$;

create function public.editar_post(p_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_post public.post;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v_post from public.post where id = p_id and removido_em is null for update;
  -- Mesmo erro para "não existe" e "não é seu": não revela nada a terceiros.
  if not found or v_post.autor_id <> v_uid then
    raise exception 'post_nao_encontrado';
  end if;
  -- Janela de 30 minutos calculada no servidor.
  if now() > v_post.criado_em + interval '30 minutes' then
    raise exception 'janela_expirada';
  end if;
  if not private.texto_post_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if v_texto = '' and not exists (select 1 from public.post_imagem i where i.post_id = p_id) then
    raise exception 'post_vazio';
  end if;
  if v_texto <> v_post.texto then
    update public.post set texto = v_texto, editado_em = now() where id = p_id;
  end if;
end;
$$;

create function public.remover_post(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  -- Exclusão lógica pelo autor. A remoção por admin (com auditoria) entra na fatia 5.
  update public.post set removido_em = now(), removido_por = v_uid
   where id = p_id and autor_id = v_uid and removido_em is null;
  if not found then
    raise exception 'post_nao_encontrado';
  end if;
end;
$$;

create function public.seguir(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id = v_uid then
    raise exception 'seguir_si_mesmo';
  end if;
  if not exists (select 1 from public.perfil where id = p_id and status = 'ativo') then
    raise exception 'perfil_nao_encontrado';
  end if;
  insert into public.seguidor (seguidor_id, seguido_id) values (v_uid, p_id) on conflict do nothing;
end;
$$;

create function public.deixar_de_seguir(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  delete from public.seguidor where seguidor_id = v_uid and seguido_id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura (security invoker: a RLS decide o que cada pessoa enxerga)
-- ---------------------------------------------------------------------------
create function public.feed_posts(
  p_aba text,
  p_autor uuid default null,
  p_post_id uuid default null,
  p_cursor_em timestamptz default null,
  p_cursor_id uuid default null,
  p_limite integer default 20
)
returns table (
  id uuid, texto text, criado_em timestamptz, editado_em timestamptz,
  autor_id uuid, autor_usuario text, autor_nome text, autor_cargo text, autor_setor text, autor_avatar_path text,
  imagens jsonb, eh_meu boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.texto, p.criado_em, p.editado_em,
         p.autor_id, a.usuario, a.nome, a.cargo, a.setor, a.avatar_path,
         coalesce((
           select jsonb_agg(jsonb_build_object('path', i.arquivo_path, 'largura', i.largura,
                                               'altura', i.altura, 'alt', i.texto_alt) order by i.posicao)
             from public.post_imagem i where i.post_id = p.id
         ), '[]'::jsonb),
         p.autor_id = (select auth.uid())
    from public.post p
    join public.perfil a on a.id = p.autor_id
   where p.removido_em is null
     and (p_post_id is null or p.id = p_post_id)
     and (p_autor is null or p.autor_id = p_autor)
     and case p_aba
           when 'geral' then true
           when 'seguindo' then (
             p.autor_id = (select auth.uid())
             or exists (select 1 from public.seguidor s
                         where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.autor_id))
           when 'perfil' then p_autor is not null
           when 'detalhe' then p_post_id is not null
           else false
         end
     and (p_cursor_em is null or (p.criado_em, p.id) < (p_cursor_em, p_cursor_id))
   order by p.criado_em desc, p.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

-- Quantos posts novos (de outras pessoas) existem desde um instante. Teto de 99.
create function public.posts_novos(p_aba text, p_desde timestamptz)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer from (
    select 1
      from public.post p
     where p.removido_em is null
       and p.criado_em > p_desde
       and p.autor_id <> (select auth.uid())
       and case p_aba
             when 'geral' then true
             when 'seguindo' then exists (select 1 from public.seguidor s
                                           where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.autor_id)
             else false
           end
     limit 99
  ) t;
$$;

-- ---------------------------------------------------------------------------
-- RLS e grants
-- ---------------------------------------------------------------------------
create policy post_select on public.post for select to authenticated
  using (
    (select private.membro_ativo())
    and removido_em is null
    and exists (select 1 from public.perfil a where a.id = autor_id and a.status = 'ativo')
  );
grant select on public.post to authenticated;

create policy post_imagem_select on public.post_imagem for select to authenticated
  using ((select private.membro_ativo()) and exists (select 1 from public.post p where p.id = post_id));
grant select on public.post_imagem to authenticated;

create policy seguidor_select on public.seguidor for select to authenticated
  using ((select private.membro_ativo()));
grant select on public.seguidor to authenticated;

revoke all on function private.normalizar_texto_post(text), private.texto_post_ok(text) from public, anon, authenticated;
revoke all on function public.publicar_post(uuid, text, jsonb), public.editar_post(uuid, text), public.remover_post(uuid),
  public.seguir(uuid), public.deixar_de_seguir(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz)
  from public, anon;
grant execute on function public.publicar_post(uuid, text, jsonb), public.editar_post(uuid, text), public.remover_post(uuid),
  public.seguir(uuid), public.deixar_de_seguir(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado de fotos de post
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', false, 5242880, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/webp', 'image/jpeg'];

-- Enviar: só membro ativo, só na própria pasta (<uid>/...), com teto de 120 arquivos por hora (4 imagens x 30 posts).
create policy posts_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'posts'
    and (select private.membro_ativo())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select count(*) from storage.objects o
          where o.bucket_id = 'posts' and o.owner_id = (select auth.uid())::text
            and o.created_at > now() - interval '1 hour') < 120
  );

-- Ler: só membro ativo e só imagem de post visível (não removido, autor ativo). Quem sabe o caminho não lê sem post.
create policy posts_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'posts'
    and (select private.membro_ativo())
    and exists (
      select 1 from public.post_imagem pi
      join public.post p on p.id = pi.post_id
      where pi.arquivo_path = name
    )
  );

-- Apagar: só o dono, só arquivo que ainda não virou imagem de post (limpeza de envio que falhou).
create policy posts_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.post_imagem pi where pi.arquivo_path = name)
  );
