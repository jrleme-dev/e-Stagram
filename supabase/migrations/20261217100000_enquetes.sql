-- Enquetes em posts (pedido do dono, 17/12/2026). Aplicada em produção em 17/12/2026 a pedido do dono.
-- um voto por pessoa, que pode ser trocado enquanto aberta; voto anônimo (ninguém, nem o admin, vê quem votou);
-- o resultado só aparece depois de votar, ao encerrar ou para o autor. Tudo decidido aqui, o cliente só mostra.
create table public.enquete (
  post_id uuid primary key references public.post (id) on delete cascade,
  encerra_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create table public.enquete_opcao (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.enquete (post_id) on delete cascade,
  posicao smallint not null check (posicao between 1 and 4),
  texto text not null check (char_length(texto) between 1 and 40),
  votos integer not null default 0 check (votos >= 0),
  unique (post_id, posicao)
);
create table public.enquete_voto (
  post_id uuid not null references public.enquete (post_id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  opcao_id uuid not null references public.enquete_opcao (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);
create index enquete_voto_opcao_idx on public.enquete_voto (opcao_id);
create index enquete_voto_perfil_idx on public.enquete_voto (perfil_id);

-- RLS ligada e sem política: ninguém lê nem grava direto; só as funções abaixo.
alter table public.enquete enable row level security;
alter table public.enquete_opcao enable row level security;
alter table public.enquete_voto enable row level security;
revoke all on public.enquete, public.enquete_opcao, public.enquete_voto from public, anon, authenticated;

-- Retrato da enquete para quem pergunta (p_uid). Os votos por opção só saem para quem já votou, para o autor ou depois de encerrar.
create function private.enquete_json(p_post uuid, p_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'encerra_em', e.encerra_em,
    'encerrada', e.encerra_em <= now(),
    'total', (select coalesce(sum(o.votos), 0) from public.enquete_opcao o where o.post_id = e.post_id),
    'meu_voto', m.voto,
    'opcoes', (
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'posicao', o.posicao, 'texto', o.texto,
        'votos', case when m.mostrar then o.votos end) order by o.posicao)
      from public.enquete_opcao o where o.post_id = e.post_id)
  )
  from public.enquete e
  join public.post p on p.id = e.post_id
  cross join lateral (
    select v.opcao_id as voto,
           (e.encerra_em <= now() or p.autor_id = p_uid or v.opcao_id is not null) as mostrar
    from (select 1) x
    left join public.enquete_voto v on v.post_id = e.post_id and v.perfil_id = p_uid
  ) m
  where e.post_id = p_post;
$$;
revoke all on function private.enquete_json(uuid, uuid) from public, anon, authenticated;

-- Publica o post (só texto) e a enquete numa transação só: se algo falhar, nada fica.
create function public.publicar_post_com_enquete(p_id uuid, p_texto text, p_opcoes text[], p_duracao_min integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ops text[] := '{}';
  v_t text;
  v_r jsonb;
  v_i integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_opcoes is null or coalesce(array_length(p_opcoes, 1), 0) not between 2 and 4 then
    raise exception 'enquete_invalida';
  end if;
  if p_duracao_min is null or p_duracao_min not in (60, 360, 1440, 4320, 10080) then
    raise exception 'enquete_invalida';
  end if;
  foreach v_t in array p_opcoes loop
    v_t := private.normalizar_texto_post(v_t);
    if v_t is null or char_length(v_t) not between 1 and 40 or v_t ~ '[\x00-\x1f\x7f]' then
      raise exception 'enquete_invalida';
    end if;
    if lower(v_t) = any (select lower(x) from unnest(v_ops) x) then
      raise exception 'enquete_invalida';
    end if;
    v_ops := v_ops || v_t;
  end loop;

  v_r := public.publicar_post(p_id, p_texto, '[]'::jsonb);
  insert into public.enquete (post_id, encerra_em) values (p_id, now() + make_interval(mins => p_duracao_min));
  for v_i in 1 .. array_length(v_ops, 1) loop
    insert into public.enquete_opcao (post_id, posicao, texto) values (p_id, v_i, v_ops[v_i]);
  end loop;
  return v_r;
end;
$$;
revoke all on function public.publicar_post_com_enquete(uuid, text, text[], integer) from public, anon;
grant execute on function public.publicar_post_com_enquete(uuid, text, text[], integer) to authenticated;

-- Enquetes dos posts visíveis (em lote, até 50 ids): uma linha por post que tem enquete.
create function public.enquetes_dos_posts(p_ids uuid[]) returns table (post_id uuid, enquete jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) > 50 then
    raise exception 'pedido_invalido';
  end if;
  return query
    select e.post_id, private.enquete_json(e.post_id, auth.uid())
      from public.enquete e
     where e.post_id = any (p_ids) and private.post_visivel(e.post_id);
end;
$$;
revoke all on function public.enquetes_dos_posts(uuid[]) from public, anon;
grant execute on function public.enquetes_dos_posts(uuid[]) to authenticated;

-- Votar (ou trocar o voto enquanto aberta). Devolve o retrato novo, já com os votos à mostra.
create function public.votar_enquete(p_post uuid, p_opcao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_encerra timestamptz;
  v_antes uuid;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_post is null or p_opcao is null then raise exception 'pedido_invalido'; end if;
  if not private.post_visivel(p_post) then raise exception 'alvo_nao_encontrado'; end if;
  select encerra_em into v_encerra from public.enquete where post_id = p_post;
  if v_encerra is null then raise exception 'alvo_nao_encontrado'; end if;
  if v_encerra <= now() then raise exception 'enquete_encerrada'; end if;
  if not exists (select 1 from public.enquete_opcao where id = p_opcao and post_id = p_post) then
    raise exception 'opcao_invalida';
  end if;
  if not private.consumir_limite('voto_enquete', 60, 60) then raise exception 'limite_votos'; end if;

  -- Serializa por pessoa e enquete: dois cliques seguidos não contam duas vezes.
  perform pg_advisory_xact_lock(hashtextextended('voto:' || p_post::text || v_uid::text, 0));
  select opcao_id into v_antes from public.enquete_voto where post_id = p_post and perfil_id = v_uid;
  if v_antes is distinct from p_opcao then
    if v_antes is null then
      insert into public.enquete_voto (post_id, perfil_id, opcao_id) values (p_post, v_uid, p_opcao);
    else
      update public.enquete_voto set opcao_id = p_opcao, criado_em = now() where post_id = p_post and perfil_id = v_uid;
      update public.enquete_opcao set votos = votos - 1 where id = v_antes;
    end if;
    update public.enquete_opcao set votos = votos + 1 where id = p_opcao;
  end if;
  return private.enquete_json(p_post, v_uid);
end;
$$;
revoke all on function public.votar_enquete(uuid, uuid) from public, anon;
grant execute on function public.votar_enquete(uuid, uuid) to authenticated;
