-- Ticket 53: boletim de novidades (popup depois de cada deploy). O boletim é cadastrado pela equipe técnica no próprio deploy
-- (insert como dono do banco, com auditoria); cada pessoa vê uma vez o boletim mais novo que ainda não leu, só com os itens
-- do seu papel ('todos' ou 'admin'). As tabelas ficam fechadas (RLS ligada, sem política, sem privilégio): tudo passa por funções
-- security definer. Quem entrou depois da publicação não vê boletins antigos (não faria sentido para ela).

-- Itens: lista de { titulo (≤60), texto (≤240), publico: 'todos' | 'admin' }, texto simples (sem marcas de HTML).
create function private.boletim_itens_ok(p_itens jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_itens) = 'array'
     and jsonb_array_length(p_itens) between 1 and 20
     and not exists (
       select 1 from jsonb_array_elements(p_itens) e
       where jsonb_typeof(e) <> 'object'
          or jsonb_typeof(e -> 'titulo') is distinct from 'string'
          or jsonb_typeof(e -> 'texto') is distinct from 'string'
          or char_length(e ->> 'titulo') not between 1 and 60
          or char_length(e ->> 'texto') not between 1 and 240
          or coalesce((e ->> 'publico') <> all (array['todos', 'admin']), true)
          or (e ->> 'titulo') ~ '[<>[:cntrl:]]'
          or (e ->> 'texto') ~ '[<>[:cntrl:]]');
$$;
revoke all on function private.boletim_itens_ok(jsonb) from public, anon, authenticated;

create table public.boletim_novidade (
  id uuid primary key default gen_random_uuid(),
  versao text not null unique check (char_length(versao) between 1 and 40 and versao !~ '[<>[:cntrl:]]'),
  titulo text not null check (char_length(titulo) between 1 and 80 and titulo !~ '[<>[:cntrl:]]'),
  resumo text check (resumo is null or (char_length(resumo) between 1 and 200 and resumo !~ '[<>[:cntrl:]]')),
  itens jsonb not null check (private.boletim_itens_ok(itens)),
  publicado_em timestamptz not null default now(),
  criado_por uuid references public.perfil (id) on delete set null
);
alter table public.boletim_novidade enable row level security;
revoke all on public.boletim_novidade from public, anon, authenticated;
create index boletim_novidade_publicado_idx on public.boletim_novidade (publicado_em desc);
create index boletim_novidade_criado_por_idx on public.boletim_novidade (criado_por);

create table public.boletim_lido (
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  boletim_id uuid not null references public.boletim_novidade (id) on delete cascade,
  lido_em timestamptz not null default now(),
  primary key (perfil_id, boletim_id)
);
alter table public.boletim_lido enable row level security;
revoke all on public.boletim_lido from public, anon, authenticated;
create index boletim_lido_boletim_idx on public.boletim_lido (boletim_id);

-- ---------------------------------------------------------------------------
-- Leitura (membro ativo): o boletim mais novo ainda não lido por quem chama, só com os itens do papel dela. Nulo se não há.
-- ---------------------------------------------------------------------------
create function public.boletim_pendente() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_papel text; v_nome text; v_criado timestamptz;
  r record; v_itens jsonb;
begin
  if not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select p.papel::text, p.nome, p.criado_em into v_papel, v_nome, v_criado from public.perfil p where p.id = v_uid;
  for r in
    select b.id, b.versao, b.titulo, b.resumo, b.itens, b.publicado_em
      from public.boletim_novidade b
     where b.publicado_em > v_criado
       and not exists (select 1 from public.boletim_lido l where l.perfil_id = v_uid and l.boletim_id = b.id)
     order by b.publicado_em desc
     limit 5
  loop
    select coalesce(jsonb_agg(jsonb_build_object('titulo', e ->> 'titulo', 'texto', e ->> 'texto') order by o), '[]'::jsonb)
      into v_itens
      from jsonb_array_elements(r.itens) with ordinality as t(e, o)
     where (e ->> 'publico') = 'todos' or ((e ->> 'publico') = 'admin' and v_papel = 'admin');
    if jsonb_array_length(v_itens) > 0 then
      return jsonb_build_object('id', r.id, 'versao', r.versao, 'titulo', r.titulo, 'resumo', r.resumo,
                                'publicado_em', r.publicado_em, 'nome', v_nome, 'itens', v_itens);
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.boletim_pendente() from public, anon;
grant execute on function public.boletim_pendente() to authenticated;

-- ---------------------------------------------------------------------------
-- Marcar como lido (membro ativo): o boletim informado e os mais antigos (nada de fila de popups).
-- ---------------------------------------------------------------------------
create function public.boletim_marcar_lido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_pub timestamptz;
begin
  if not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('boletim_lido', 30) then raise exception 'limite_acoes' using errcode = 'P0001'; end if;
  select b.publicado_em into v_pub from public.boletim_novidade b where b.id = p_id;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0001'; end if;
  insert into public.boletim_lido (perfil_id, boletim_id)
  select v_uid, b.id from public.boletim_novidade b where b.publicado_em <= v_pub
  on conflict do nothing;
end;
$$;
revoke all on function public.boletim_marcar_lido(uuid) from public, anon;
grant execute on function public.boletim_marcar_lido(uuid) to authenticated;
