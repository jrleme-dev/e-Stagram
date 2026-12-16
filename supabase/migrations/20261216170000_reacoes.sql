-- Reações em posts e comentários (pedido do dono em 16/12/2026): 6 reações fixas, uma por pessoa e por alvo.
-- Mesmos códigos dos Instants: coracao, riso, surpresa, triste, joia, fogo. A "curtida" atual vira a reação 'coracao'.
-- Contadores por reação são calculados na consulta (agrupados, paginados e com índice); curtidas_total continua sendo o total de reações do post.
-- O cliente nunca decide permissão, limite ou contagem: tudo em funções security definer com search_path vazio.

alter table public.curtida
  add column reacao text not null default 'coracao' check (reacao in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo'));

create table public.comentario_reacao (
  comentario_id uuid not null references public.comentario (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  reacao text not null check (reacao in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo')),
  criado_em timestamptz not null default now(),
  primary key (comentario_id, perfil_id)
);
alter table public.comentario_reacao enable row level security;
create index comentario_reacao_perfil_idx on public.comentario_reacao (perfil_id);
-- Sem política: ninguém lê ou escreve a tabela direto; só as funções abaixo (security definer).

-- Comentário visível ao chamador: não removido, de autor ativo, em post visível.
create function private.comentario_visivel(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.comentario c join public.perfil a on a.id = c.autor_id
     where c.id = p_id and c.removido_em is null and a.status = 'ativo' and private.post_visivel(c.post_id));
$$;
revoke all on function private.comentario_visivel(uuid) from public, anon, authenticated;

create function private.reacao_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo');
$$;
revoke all on function private.reacao_ok(text) from public, anon, authenticated;

-- Reagir a um post (ou trocar a reação). Devolve o total de reações do post. Trocar não muda o total nem renotifica.
create function public.reagir_post(p_post uuid, p_reacao text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_total integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.reacao_ok(p_reacao) then
    raise exception 'reacao_invalida';
  end if;
  if not private.consumir_limite('curtir', 60) then
    raise exception 'limite_acoes';
  end if;
  if p_post is null or not private.post_visivel(p_post) then
    raise exception 'post_nao_encontrado';
  end if;
  insert into public.curtida (post_id, perfil_id, reacao) values (p_post, v_uid, p_reacao)
  on conflict (post_id, perfil_id) do update set reacao = excluded.reacao;
  select curtidas_total into v_total from public.post where id = p_post;
  return v_total;
end;
$$;

create function public.reagir_comentario(p_id uuid, p_reacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.reacao_ok(p_reacao) then
    raise exception 'reacao_invalida';
  end if;
  if not private.consumir_limite('curtir', 60) then
    raise exception 'limite_acoes';
  end if;
  if p_id is null or not private.comentario_visivel(p_id) then
    raise exception 'comentario_nao_encontrado';
  end if;
  insert into public.comentario_reacao (comentario_id, perfil_id, reacao) values (p_id, v_uid, p_reacao)
  on conflict (comentario_id, perfil_id) do update set reacao = excluded.reacao;
end;
$$;

create function public.remover_reacao_comentario(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('curtir', 60) then
    raise exception 'limite_acoes';
  end if;
  delete from public.comentario_reacao where comentario_id = p_id and perfil_id = v_uid;
end;
$$;

-- Contagem por reação (e a minha) dos posts e comentários de uma página. Só devolve alvos visíveis; no máximo 50 ids.
create function public.reacoes_de_posts(p_ids uuid[])
returns table (alvo_id uuid, reacao text, qtd integer, minha boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 50 then raise exception 'pedido_invalido'; end if;
  return query
    select c.post_id, c.reacao, count(*)::integer, bool_or(c.perfil_id = auth.uid())
      from public.curtida c
     where c.post_id = any (select i from unnest(p_ids) as i where private.post_visivel(i))
     group by c.post_id, c.reacao;
end;
$$;

create function public.reacoes_de_comentarios(p_ids uuid[])
returns table (alvo_id uuid, reacao text, qtd integer, minha boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 50 then raise exception 'pedido_invalido'; end if;
  return query
    select r.comentario_id, r.reacao, count(*)::integer, bool_or(r.perfil_id = auth.uid())
      from public.comentario_reacao r
     where r.comentario_id = any (select i from unnest(p_ids) as i where private.comentario_visivel(i))
     group by r.comentario_id, r.reacao;
end;
$$;

revoke all on function public.reagir_post(uuid, text), public.reagir_comentario(uuid, text), public.remover_reacao_comentario(uuid),
  public.reacoes_de_posts(uuid[]), public.reacoes_de_comentarios(uuid[]) from public, anon;
grant execute on function public.reagir_post(uuid, text), public.reagir_comentario(uuid, text), public.remover_reacao_comentario(uuid),
  public.reacoes_de_posts(uuid[]), public.reacoes_de_comentarios(uuid[]) to authenticated;
