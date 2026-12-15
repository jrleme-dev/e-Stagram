-- Fatia 4: interações. Curtidas, comentários (um nível), notificações, limites de uso, diretório de pessoas e
-- listas de seguidores. O cliente nunca decide permissão, limite ou contador: tudo aqui no banco.
-- Decisão: sem Realtime no navegador (não há cliente do Supabase no browser, por segurança). O aviso de
-- notificações e de posts novos é feito por consulta periódica (Server Action) a cada 60 s.

-- ---------------------------------------------------------------------------
-- Limite de uso por ação (janela fixa, atômico: o upsert serializa pelo bloqueio da linha)
-- ---------------------------------------------------------------------------
create table private.limite_uso (
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  acao text not null check (char_length(acao) between 1 and 40),
  janela timestamptz not null,
  n integer not null default 0,
  primary key (perfil_id, acao, janela)
);
alter table private.limite_uso enable row level security;
revoke all on private.limite_uso from public, anon, authenticated;

create function private.consumir_limite(p_acao text, p_max integer, p_janela_seg integer default 60)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_janela timestamptz := to_timestamp(floor(extract(epoch from now()) / p_janela_seg) * p_janela_seg);
  v_n integer;
begin
  if v_uid is null then
    return false;
  end if;
  -- Limpeza oportunista das janelas antigas só deste usuário (índice pela chave primária).
  delete from private.limite_uso where perfil_id = v_uid and janela < now() - interval '1 hour';
  insert into private.limite_uso as l (perfil_id, acao, janela, n) values (v_uid, p_acao, v_janela, 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning n into v_n;
  return v_n <= p_max;
end;
$$;
revoke all on function private.consumir_limite(text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
alter table public.post
  add column curtidas_total integer not null default 0 check (curtidas_total >= 0),
  add column comentarios_total integer not null default 0 check (comentarios_total >= 0);

create table public.curtida (
  post_id uuid not null references public.post (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);
alter table public.curtida enable row level security;
create index curtida_perfil_idx on public.curtida (perfil_id);

create table public.comentario (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post (id) on delete cascade,
  autor_id uuid not null references public.perfil (id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 500),
  criado_em timestamptz not null default now(),
  removido_em timestamptz,
  removido_por uuid references public.perfil (id) on delete set null
);
alter table public.comentario enable row level security;
create index comentario_post_idx on public.comentario (post_id, criado_em, id) where removido_em is null;
create index comentario_autor_idx on public.comentario (autor_id, criado_em);
create index comentario_removido_por_idx on public.comentario (removido_por) where removido_por is not null;

create type public.tipo_notificacao as enum ('seguidor', 'curtida', 'comentario', 'moderacao');

create table public.notificacao (
  id uuid primary key default gen_random_uuid(),
  destinatario_id uuid not null references public.perfil (id) on delete cascade,
  tipo public.tipo_notificacao not null,
  ator_id uuid references public.perfil (id) on delete set null,
  post_id uuid references public.post (id) on delete cascade,
  comentario_id uuid references public.comentario (id) on delete cascade,
  qtd integer not null default 1 check (qtd >= 1),
  texto text check (texto is null or char_length(texto) <= 300),
  criado_em timestamptz not null default now(),
  lida_em timestamptz
);
alter table public.notificacao enable row level security;
create index notificacao_dest_idx on public.notificacao (destinatario_id, criado_em desc, id desc);
create index notificacao_ator_idx on public.notificacao (ator_id) where ator_id is not null;
create index notificacao_post_idx on public.notificacao (post_id) where post_id is not null;
create index notificacao_comentario_idx on public.notificacao (comentario_id) where comentario_id is not null;
-- Curtidas não lidas do mesmo post viram uma só notificação ("X e mais N curtiram").
create unique index notificacao_curtida_agrupada on public.notificacao (destinatario_id, post_id)
  where tipo = 'curtida' and lida_em is null;

-- ---------------------------------------------------------------------------
-- Gatilhos: contadores e notificações (security definer; atualização atômica por n = n + 1)
-- ---------------------------------------------------------------------------
create function private.curtida_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid;
begin
  update public.post set curtidas_total = curtidas_total + 1 where id = new.post_id
  returning autor_id into v_dest;
  if v_dest is not null and v_dest <> new.perfil_id then
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id)
    values (v_dest, 'curtida', new.perfil_id, new.post_id)
    on conflict (destinatario_id, post_id) where tipo = 'curtida' and lida_em is null
    do update set qtd = public.notificacao.qtd + 1, ator_id = excluded.ator_id, criado_em = now();
  end if;
  return null;
end;
$$;

create function private.curtida_depois_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid;
begin
  update public.post set curtidas_total = greatest(curtidas_total - 1, 0) where id = old.post_id
  returning autor_id into v_dest;
  if v_dest is not null then
    -- Desfaz a parte desta curtida na notificação ainda não lida e reaponta para quem curtiu por último.
    update public.notificacao n
       set qtd = n.qtd - 1,
           ator_id = coalesce((select c.perfil_id from public.curtida c
                                where c.post_id = old.post_id and c.perfil_id <> v_dest
                                order by c.criado_em desc limit 1), n.ator_id)
     where n.destinatario_id = v_dest and n.post_id = old.post_id and n.tipo = 'curtida' and n.lida_em is null;
    delete from public.notificacao
     where destinatario_id = v_dest and post_id = old.post_id and tipo = 'curtida' and lida_em is null and qtd < 1;
  end if;
  return null;
end;
$$;

create function private.comentario_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid;
begin
  update public.post set comentarios_total = comentarios_total + 1 where id = new.post_id
  returning autor_id into v_dest;
  if v_dest is not null and v_dest <> new.autor_id then
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
    values (v_dest, 'comentario', new.autor_id, new.post_id, new.id);
  end if;
  return null;
end;
$$;

create function private.comentario_depois_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.removido_em is null and new.removido_em is not null then
    update public.post set comentarios_total = greatest(comentarios_total - 1, 0) where id = new.post_id;
    delete from public.notificacao where comentario_id = new.id;
  end if;
  return null;
end;
$$;

create function private.seguidor_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Seguir e deixar de seguir em laço não gera enxurrada: uma notificação por par a cada 24 h.
  if not exists (select 1 from public.notificacao
                  where destinatario_id = new.seguido_id and ator_id = new.seguidor_id and tipo = 'seguidor'
                    and criado_em > now() - interval '24 hours') then
    insert into public.notificacao (destinatario_id, tipo, ator_id) values (new.seguido_id, 'seguidor', new.seguidor_id);
  end if;
  return null;
end;
$$;

create trigger curtida_ai after insert on public.curtida for each row execute function private.curtida_depois_insert();
create trigger curtida_ad after delete on public.curtida for each row execute function private.curtida_depois_delete();
create trigger comentario_ai after insert on public.comentario for each row execute function private.comentario_depois_insert();
create trigger comentario_au after update of removido_em on public.comentario for each row execute function private.comentario_depois_update();
create trigger seguidor_ai after insert on public.seguidor for each row execute function private.seguidor_depois_insert();

revoke all on function private.curtida_depois_insert(), private.curtida_depois_delete(),
  private.comentario_depois_insert(), private.comentario_depois_update(), private.seguidor_depois_insert()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções de escrita
-- ---------------------------------------------------------------------------
create function private.post_visivel(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post p join public.perfil a on a.id = p.autor_id
                  where p.id = p_post and p.removido_em is null and a.status = 'ativo');
$$;
revoke all on function private.post_visivel(uuid) from public, anon, authenticated;

create function private.texto_comentario_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) between 1 and 500 and p !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
$$;
revoke all on function private.texto_comentario_ok(text) from public, anon, authenticated;

create function public.curtir(p_post uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_total integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('curtir', 60) then
    raise exception 'limite_acoes';
  end if;
  if p_post is null or not private.post_visivel(p_post) then
    raise exception 'post_nao_encontrado';
  end if;
  insert into public.curtida (post_id, perfil_id) values (p_post, v_uid) on conflict do nothing;
  select curtidas_total into v_total from public.post where id = p_post;
  return v_total;
end;
$$;

create function public.descurtir(p_post uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_total integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('curtir', 60) then
    raise exception 'limite_acoes';
  end if;
  delete from public.curtida where post_id = p_post and perfil_id = v_uid;
  select curtidas_total into v_total from public.post where id = p_post;
  return coalesce(v_total, 0);
end;
$$;

create function public.comentar(p_id uuid, p_post_id uuid, p_texto text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'comentario_invalido';
  end if;
  if v_texto = '' then
    raise exception 'comentario_vazio';
  end if;
  if not private.texto_comentario_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if p_post_id is null or not private.post_visivel(p_post_id) then
    raise exception 'post_nao_encontrado';
  end if;
  if not private.consumir_limite('comentar', 10) then
    raise exception 'limite_comentarios';
  end if;
  insert into public.comentario (id, post_id, autor_id, texto) values (p_id, p_post_id, v_uid, v_texto);
end;
$$;

create function public.remover_comentario(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  -- Exclusão lógica pelo próprio autor. Mesma resposta para comentário alheio e inexistente (sem IDOR).
  update public.comentario set removido_em = now(), removido_por = v_uid
   where id = p_id and autor_id = v_uid and removido_em is null;
  if not found then
    raise exception 'comentario_nao_encontrado';
  end if;
end;
$$;

create function public.marcar_notificacoes_lidas()
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  update public.notificacao set lida_em = now() where destinatario_id = v_uid and lida_em is null;
  -- Retenção de 90 dias (spec), aplicada às notificações da própria pessoa.
  delete from public.notificacao where destinatario_id = v_uid and criado_em < now() - interval '90 days';
end;
$$;

-- seguir passa a respeitar o limite de uso (30 por minuto)
create or replace function public.seguir(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id = v_uid then
    raise exception 'seguir_si_mesmo';
  end if;
  if not private.consumir_limite('seguir', 30) then
    raise exception 'limite_acoes';
  end if;
  if not exists (select 1 from public.perfil where id = p_id and status = 'ativo') then
    raise exception 'perfil_nao_encontrado';
  end if;
  insert into public.seguidor (seguidor_id, seguido_id) values (v_uid, p_id) on conflict do nothing;
end;
$$;

create or replace function public.deixar_de_seguir(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('seguir', 30) then
    raise exception 'limite_acoes';
  end if;
  delete from public.seguidor where seguidor_id = v_uid and seguido_id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura (security invoker: a RLS decide o que cada pessoa enxerga)
-- ---------------------------------------------------------------------------
drop function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer);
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
  imagens jsonb, eh_meu boolean, curtidas integer, comentarios integer, eu_curti boolean
)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.texto, p.criado_em, p.editado_em,
         p.autor_id, a.usuario, a.nome, a.cargo, a.setor, a.avatar_path,
         coalesce((
           select jsonb_agg(jsonb_build_object('path', i.arquivo_path, 'largura', i.largura,
                                               'altura', i.altura, 'alt', i.texto_alt) order by i.posicao)
             from public.post_imagem i where i.post_id = p.id
         ), '[]'::jsonb),
         p.autor_id = (select auth.uid()),
         p.curtidas_total, p.comentarios_total,
         exists (select 1 from public.curtida c where c.post_id = p.id and c.perfil_id = (select auth.uid()))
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

create function public.listar_comentarios(
  p_post_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid())
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
   where c.post_id = p_post_id and c.removido_em is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

create function public.listar_notificacoes(
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, tipo public.tipo_notificacao, qtd integer, criado_em timestamptz, lida boolean,
  ator_usuario text, ator_nome text, post_id uuid, post_trecho text, comentario_trecho text, texto text
)
language sql stable security invoker set search_path = '' as $$
  select n.id, n.tipo, n.qtd, n.criado_em, n.lida_em is not null,
         a.usuario, a.nome, n.post_id, left(p.texto, 80), left(c.texto, 100), n.texto
    from public.notificacao n
    left join public.perfil a on a.id = n.ator_id
    left join public.post p on p.id = n.post_id
    left join public.comentario c on c.id = n.comentario_id
   where n.destinatario_id = (select auth.uid())
     and (n.post_id is null or p.id is not null)
     and (p_cursor_em is null or (n.criado_em, n.id) < (p_cursor_em, p_cursor_id))
   order by n.criado_em desc, n.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

create function public.notificacoes_nao_lidas()
returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from (
    select 1 from public.notificacao n
     where n.destinatario_id = (select auth.uid()) and n.lida_em is null
     limit 99
  ) t;
$$;

create function public.buscar_pessoas(
  p_q text default null, p_cursor_nome text default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, usuario text, nome text, cargo text, setor text, nome_ordem text, eu_sigo boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.usuario, p.nome, p.cargo, p.setor, lower(p.nome),
         exists (select 1 from public.seguidor s where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.id)
    from public.perfil p
   where p.id <> (select auth.uid())
     and (
       coalesce(btrim(p_q), '') = ''
       or p.nome ilike '%' || replace(replace(replace(left(btrim(p_q), 40), '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or p.usuario ilike '%' || replace(replace(replace(left(btrim(p_q), 40), '\', '\\'), '%', '\%'), '_', '\_') || '%'
     )
     and (p_cursor_nome is null or (lower(p.nome), p.id) > (p_cursor_nome, p_cursor_id))
   order by lower(p.nome), p.id
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

create function public.listar_seguidores(
  p_perfil uuid, p_tipo text, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, usuario text, nome text, cargo text, setor text, criado_em timestamptz, eu_sigo boolean, eh_eu boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.usuario, p.nome, p.cargo, p.setor, s.criado_em,
         exists (select 1 from public.seguidor x where x.seguidor_id = (select auth.uid()) and x.seguido_id = p.id),
         p.id = (select auth.uid())
    from public.seguidor s
    join public.perfil p on p.id = case p_tipo when 'seguidores' then s.seguidor_id else s.seguido_id end
   where case p_tipo when 'seguidores' then s.seguido_id = p_perfil
                     when 'seguindo' then s.seguidor_id = p_perfil
                     else false end
     and (p_cursor_em is null or (s.criado_em, p.id) < (p_cursor_em, p_cursor_id))
   order by s.criado_em desc, p.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

-- ---------------------------------------------------------------------------
-- RLS e grants
-- ---------------------------------------------------------------------------
-- Curtida: cada pessoa vê só as próprias (quem curtiu não é exposto; só o total).
create policy curtida_select on public.curtida for select to authenticated
  using ((select private.membro_ativo()) and perfil_id = (select auth.uid()));
grant select on public.curtida to authenticated;

create policy comentario_select on public.comentario for select to authenticated
  using (
    (select private.membro_ativo())
    and removido_em is null
    and exists (select 1 from public.post p where p.id = post_id)
    and exists (select 1 from public.perfil a where a.id = autor_id and a.status = 'ativo')
  );
grant select on public.comentario to authenticated;

create policy notificacao_select on public.notificacao for select to authenticated
  using ((select private.membro_ativo()) and destinatario_id = (select auth.uid()));
grant select on public.notificacao to authenticated;

revoke all on function
  public.curtir(uuid), public.descurtir(uuid), public.comentar(uuid, uuid, text), public.remover_comentario(uuid),
  public.marcar_notificacoes_lidas(), public.seguir(uuid), public.deixar_de_seguir(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer),
  public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_notificacoes(timestamptz, uuid, integer), public.notificacoes_nao_lidas(),
  public.buscar_pessoas(text, text, uuid, integer), public.listar_seguidores(uuid, text, timestamptz, uuid, integer)
  from public, anon;
grant execute on function
  public.curtir(uuid), public.descurtir(uuid), public.comentar(uuid, uuid, text), public.remover_comentario(uuid),
  public.marcar_notificacoes_lidas(), public.seguir(uuid), public.deixar_de_seguir(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer),
  public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_notificacoes(timestamptz, uuid, integer), public.notificacoes_nao_lidas(),
  public.buscar_pessoas(text, text, uuid, integer), public.listar_seguidores(uuid, text, timestamptz, uuid, integer)
  to authenticated;
