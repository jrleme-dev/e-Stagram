-- Ticket 32: menções (@usuario) em comentários e respostas. Mesmas regras dos posts: só membro ativo pode ser marcado,
-- no máximo 5 por comentário, 30 marcações novas por 24 h (posts e comentários somados), aviso no sino e por push.
-- A validação do @ acontece só aqui, no banco; o cliente apenas sugere.
-- comentario_mencao: RLS ligada, sem política e sem privilégio (leitura e escrita só por funções security definer).

create table public.comentario_mencao (
  comentario_id uuid not null references public.comentario (id) on delete cascade,
  mencionado_id uuid not null references public.perfil (id) on delete cascade,
  autor_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (comentario_id, mencionado_id),
  check (mencionado_id <> autor_id)
);
alter table public.comentario_mencao enable row level security;
revoke all on public.comentario_mencao from anon, authenticated;
create index comentario_mencao_autor_idx on public.comentario_mencao (autor_id, criado_em desc);
create index comentario_mencao_mencionado_idx on public.comentario_mencao (mencionado_id);

-- A unicidade do aviso de menção de post passa a valer só para avisos sem comentário; comentário tem a sua própria.
drop index public.notificacao_mencao_unica;
create unique index notificacao_mencao_unica on public.notificacao (destinatario_id, post_id) where tipo = 'mencao' and comentario_id is null;
create unique index notificacao_mencao_comentario_unica on public.notificacao (destinatario_id, comentario_id) where tipo = 'mencao' and comentario_id is not null;

-- registrar_mencoes (posts): igual à anterior, só o ON CONFLICT acompanha o novo índice parcial; o limite diário soma comentários.
create or replace function private.registrar_mencoes(p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_novos uuid[];
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor;
  if cardinality(v_ids) > 5 then raise exception 'mencoes_excesso'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select coalesce(array_agg(x), '{}'::uuid[]) into v_novos
    from unnest(v_ids) x
   where not exists (select 1 from public.post_mencao m where m.post_id = p_post and m.mencionado_id = x);
  if cardinality(v_novos) > 0 and
     (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + (select count(*) from public.comentario_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + cardinality(v_novos) > 30 then
    raise exception 'limite_mencoes';
  end if;

  delete from public.post_mencao where post_id = p_post and mencionado_id <> all (v_ids);
  insert into public.post_mencao (post_id, mencionado_id, autor_id)
  select p_post, x, p_autor from unnest(v_novos) x;
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id)
  select x, 'mencao', p_autor, p_post from unnest(v_novos) x
  on conflict (destinatario_id, post_id) where tipo = 'mencao' and comentario_id is null do nothing;
end;
$$;
revoke all on function private.registrar_mencoes(uuid, uuid, text) from public, anon, authenticated;

create function private.registrar_mencoes_comentario(p_comentario uuid, p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_total integer;
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor;
  if cardinality(v_ids) = 0 then return; end if;
  if cardinality(v_ids) > 5 then raise exception 'mencoes_excesso'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + (select count(*) from public.comentario_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + cardinality(v_ids) into v_total;
  if v_total > 30 then raise exception 'limite_mencoes'; end if;

  insert into public.comentario_mencao (comentario_id, mencionado_id, autor_id)
  select p_comentario, x, p_autor from unnest(v_ids) x;
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
  select x, 'mencao', p_autor, p_post, p_comentario from unnest(v_ids) x
  on conflict (destinatario_id, comentario_id) where tipo = 'mencao' and comentario_id is not null do nothing;
end;
$$;
revoke all on function private.registrar_mencoes_comentario(uuid, uuid, uuid, text) from public, anon, authenticated;

-- comentar: igual à versão anterior (figurinhas), mais o registro das menções logo após a inserção.
create or replace function public.comentar(p_id uuid, p_post_id uuid, p_texto text, p_resposta_a uuid default null, p_figurinha_id uuid default null)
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
  if v_texto <> '' then
    perform private.registrar_mencoes_comentario(p_id, p_post_id, v_uid, v_texto);
  end if;
end;
$$;
revoke all on function public.comentar(uuid, uuid, text, uuid, uuid) from public, anon;
grant execute on function public.comentar(uuid, uuid, text, uuid, uuid) to authenticated;

-- Quem foi marcado em cada comentário (só perfis ativos, comentários não removidos de posts visíveis).
create function public.mencoes_de_comentarios(p_ids uuid[])
returns table (comentario_id uuid, usuario text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 50 then raise exception 'pedido_invalido'; end if;
  return query
    select m.comentario_id, p.usuario
      from public.comentario_mencao m
      join public.comentario c on c.id = m.comentario_id and c.removido_em is null and private.post_visivel(c.post_id)
      join public.perfil p on p.id = m.mencionado_id and p.status = 'ativo'
     where m.comentario_id = any (p_ids);
end;
$$;
revoke all on function public.mencoes_de_comentarios(uuid[]) from public, anon;
grant execute on function public.mencoes_de_comentarios(uuid[]) to authenticated;
