-- Figurinhas em comentários e respostas (pedido do dono em 16/12/2026).
-- Biblioteca COMUM da rede: toda figurinha é guardada uma única vez, identificada pelo SHA-256 do arquivo WebP
-- (o arquivo vive em figurinhas/<hash>.webp). Quem cria uma figurinha idêntica a uma existente reutiliza a que já está lá.
-- Limites (decisão do dono): 30 figurinhas criadas por pessoa, 20 criações por dia, 20 usos por hora.
-- O cliente nunca decide permissão, limite ou contador: tudo em funções security definer com search_path vazio.

-- ---------------------------------------------------------------------------
-- Tabela
-- ---------------------------------------------------------------------------
create table public.figurinha (
  id uuid primary key default gen_random_uuid(),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  path text generated always as (hash || '.webp') stored,
  animada boolean not null default false,
  bytes integer not null check (bytes between 1 and 512000),
  -- Estática até 100 KB; animada até 500 KB.
  constraint figurinha_tamanho_ok check (animada or bytes <= 102400),
  criador_id uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  removido_em timestamptz,
  removido_por uuid references public.perfil (id) on delete set null
);
alter table public.figurinha enable row level security;
create index figurinha_criador_idx on public.figurinha (criador_id, criado_em);
create index figurinha_lista_idx on public.figurinha (criado_em desc, id desc) where removido_em is null;
create index figurinha_removido_por_idx on public.figurinha (removido_por) where removido_por is not null;

-- Membro ativo lê as figurinhas não removidas; ninguém escreve direto (só as funções abaixo).
create policy figurinha_select on public.figurinha for select to authenticated
  using ((select private.membro_ativo()) and removido_em is null);

alter table public.comentario add column figurinha_id uuid references public.figurinha (id) on delete set null;
create index comentario_figurinha_idx on public.comentario (figurinha_id) where figurinha_id is not null;
-- Comentário precisa de texto (1 a 500) ou de figurinha (texto pode ficar vazio).
alter table public.comentario drop constraint comentario_texto_check;
alter table public.comentario add constraint comentario_texto_check
  check (char_length(texto) <= 500 and (char_length(texto) >= 1 or figurinha_id is not null));

-- ---------------------------------------------------------------------------
-- Storage: bucket privado, só WebP até 500 KB; nome do arquivo = hash (64 hex) + .webp
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('figurinhas', 'figurinhas', false, 512000, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = 512000, allowed_mime_types = array['image/webp'];

-- Enviar: membro ativo, nome no formato do hash, sem sobrescrever (não há política de update), teto de 20 envios por hora.
create policy figurinhas_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and name ~ '^[0-9a-f]{64}\.webp$'
    and (select count(*) from storage.objects o
          where o.bucket_id = 'figurinhas' and o.owner_id = (select auth.uid())::text
            and o.created_at > now() - interval '1 hour') < 20
  );

-- Ler: membro ativo e só figurinha registrada e não removida.
create policy figurinhas_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and exists (select 1 from public.figurinha f where f.path = name and f.removido_em is null)
  );

-- Apagar: só o próprio envio que ainda não virou figurinha (limpeza de envio que falhou).
create policy figurinhas_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'figurinhas'
    and owner_id = (select auth.uid())::text
    and not exists (select 1 from public.figurinha f where f.path = name)
  );

-- ---------------------------------------------------------------------------
-- Funções
-- ---------------------------------------------------------------------------
-- Já existe figurinha com este conteúdo? Devolve o id (para o cliente nem enviar o arquivo de novo) ou nulo.
create function public.figurinha_por_hash(p_hash text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_f public.figurinha;
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'figurinha_invalida';
  end if;
  select * into v_f from public.figurinha where hash = p_hash;
  if not found then return null; end if;
  if v_f.removido_em is not null then raise exception 'figurinha_indisponivel'; end if;
  return v_f.id;
end;
$$;

-- Registra a figurinha cujo arquivo já foi enviado ao bucket. Se o conteúdo já existe, devolve a existente (sem contar no limite).
create function public.registrar_figurinha(p_hash text, p_animada boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_f public.figurinha; v_bytes bigint; v_id uuid; v_max bigint;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_animada is null then
    raise exception 'figurinha_invalida';
  end if;
  select * into v_f from public.figurinha where hash = p_hash;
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
  insert into public.figurinha (hash, animada, bytes, criador_id) values (p_hash, p_animada, v_bytes::integer, v_uid)
  on conflict (hash) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.figurinha where hash = p_hash and removido_em is null;
    if v_id is null then raise exception 'figurinha_indisponivel'; end if;
  end if;
  return v_id;
end;
$$;

-- Biblioteca: mais novas primeiro; "minhas" filtra as que eu criei. Paginada (máx. 50), só não removidas (RLS).
create function public.listar_figurinhas(
  p_minhas boolean default false, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 30
)
returns table (id uuid, path text, animada boolean, minha boolean, criado_em timestamptz)
language sql stable security invoker set search_path = '' as $$
  select f.id, f.path, f.animada, f.criador_id = (select auth.uid()), f.criado_em
    from public.figurinha f
   where (not coalesce(p_minhas, false) or f.criador_id = (select auth.uid()))
     and (p_cursor_em is null or (f.criado_em, f.id) < (p_cursor_em, p_cursor_id))
   order by f.criado_em desc, f.id desc
   limit greatest(1, least(coalesce(p_limite, 30), 50));
$$;

-- Admin remove uma figurinha da rede (some de todos os comentários; o hash fica bloqueado, o conteúdo não volta). Auditado.
create function public.admin_remover_figurinha(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := auth.uid(); v_criador uuid; v_motivo text;
begin
  perform private.exigir_admin();
  v_motivo := private.motivo_ok(p_motivo);
  update public.figurinha set removido_em = now(), removido_por = v_admin
   where id = p_id and removido_em is null returning criador_id into v_criador;
  if not found then raise exception 'figurinha_nao_encontrada'; end if;
  perform private.registrar_auditoria(v_admin, 'figurinha_removida_admin', 'figurinha', p_id::text, v_motivo,
                                      jsonb_build_object('criador', v_criador));
end;
$$;

-- ---------------------------------------------------------------------------
-- Comentários com figurinha
-- ---------------------------------------------------------------------------
drop function public.comentar(uuid, uuid, text, uuid);
create function public.comentar(p_id uuid, p_post_id uuid, p_texto text, p_resposta_a uuid default null, p_figurinha_id uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_raiz uuid;
  v_pai record;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'comentario_invalido';
  end if;
  if v_texto = '' and p_figurinha_id is null then
    raise exception 'comentario_vazio';
  end if;
  if v_texto <> '' and not private.texto_comentario_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if p_post_id is null or not private.post_visivel(p_post_id) then
    raise exception 'post_nao_encontrado';
  end if;
  if p_resposta_a is not null then
    select c.id, c.resposta_a into v_pai
      from public.comentario c
      join public.perfil a on a.id = c.autor_id and a.status = 'ativo'
     where c.id = p_resposta_a and c.post_id = p_post_id and c.removido_em is null;
    if not found then
      raise exception 'comentario_nao_encontrado';
    end if;
    v_raiz := coalesce(v_pai.resposta_a, v_pai.id);
  end if;
  if p_figurinha_id is not null then
    if not exists (select 1 from public.figurinha where id = p_figurinha_id and removido_em is null) then
      raise exception 'figurinha_nao_encontrada';
    end if;
    if not private.consumir_limite('figurinha_uso', 20, 3600) then
      raise exception 'limite_figurinhas';
    end if;
  end if;
  if not private.consumir_limite('comentar', 10) then
    raise exception 'limite_comentarios';
  end if;
  insert into public.comentario (id, post_id, autor_id, texto, resposta_a, figurinha_id)
  values (p_id, p_post_id, v_uid, v_texto, v_raiz, p_figurinha_id);
end;
$$;

drop function public.listar_comentarios(uuid, timestamptz, uuid, integer);
create function public.listar_comentarios(
  p_post_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer,
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()),
         (select count(*)::integer from public.comentario r where r.resposta_a = c.id and r.removido_em is null),
         c.figurinha_id, f.path, f.animada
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
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()), 0,
         c.figurinha_id, f.path, f.animada
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
    left join public.figurinha f on f.id = c.figurinha_id
   where c.resposta_a = p_comentario_id and c.removido_em is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

revoke all on function public.figurinha_por_hash(text), public.registrar_figurinha(text, boolean),
  public.listar_figurinhas(boolean, timestamptz, uuid, integer), public.admin_remover_figurinha(uuid, text),
  public.comentar(uuid, uuid, text, uuid, uuid), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.figurinha_por_hash(text), public.registrar_figurinha(text, boolean),
  public.listar_figurinhas(boolean, timestamptz, uuid, integer), public.admin_remover_figurinha(uuid, text),
  public.comentar(uuid, uuid, text, uuid, uuid), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) to authenticated;
