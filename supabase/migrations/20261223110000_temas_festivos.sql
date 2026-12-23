-- Ticket 51b: exceções dos temas festivos. O calendário das datas padrão vive no código (web e Android); o banco guarda só
-- (a) datas padrão desligadas num ano e (b) datas extras criadas pela Administração, sempre com paleta já aprovada.
-- As tabelas ficam fechadas (RLS ligada, sem política, sem privilégio): tudo passa por funções security definer.
-- O 'setor' do perfil nunca entra aqui: o público do tema é sempre "todos".

create table public.festivo_desligado (
  festa text not null check (festa in ('natal', 'anoNovo', 'pascoa', 'maes', 'pais', 'criancas', 'trabalhador', 'junina')),
  ano integer not null check (ano between 2026 and 2100),
  desligado_por uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  primary key (festa, ano)
);
alter table public.festivo_desligado enable row level security;
revoke all on public.festivo_desligado from public, anon, authenticated;

create table public.festivo_extra (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 40),
  saudacao text check (saudacao is null or char_length(saudacao) between 1 and 60),
  paleta text not null check (paleta in ('natal', 'anoNovo', 'pascoa', 'maes', 'pais', 'criancas', 'trabalhador', 'junina')),
  inicio date not null,
  fim date not null,
  criado_por uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (fim >= inicio and fim - inicio <= 13)
);
alter table public.festivo_extra enable row level security;
revoke all on public.festivo_extra from public, anon, authenticated;
create index festivo_extra_fim_idx on public.festivo_extra (fim);
create index festivo_desligado_perfil_idx on public.festivo_desligado (desligado_por);
create index festivo_extra_criado_por_idx on public.festivo_extra (criado_por);

-- ---------------------------------------------------------------------------
-- Leitura (membro ativo): só o que ainda importa (extras que não terminaram há mais de 1 dia; desligadas do ano passado em diante).
-- ---------------------------------------------------------------------------
create function public.festivo_excecoes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_hoje date := private.agenda_hoje();
begin
  if not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return jsonb_build_object(
    'desligadas', coalesce((select jsonb_agg(d.festa || ':' || d.ano order by d.ano, d.festa)
                              from public.festivo_desligado d where d.ano >= extract(year from v_hoje)::integer - 1), '[]'::jsonb),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'saudacao', e.saudacao, 'paleta', e.paleta,
                                                             'inicio', e.inicio, 'fim', e.fim) order by e.inicio, e.criado_em)
                          from public.festivo_extra e where e.fim >= v_hoje - 1), '[]'::jsonb));
end;
$$;
revoke all on function public.festivo_excecoes() from public, anon;
grant execute on function public.festivo_excecoes() to authenticated;

-- ---------------------------------------------------------------------------
-- Escrita (admin com 2FA): desligar/religar uma data padrão num ano
-- ---------------------------------------------------------------------------
create function public.admin_festivo_desligar(p_festa text, p_ano integer, p_desligar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ator uuid := auth.uid();
  v_ano integer := extract(year from private.agenda_hoje())::integer;
begin
  if not private.eh_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('festivo_admin', 40) then raise exception 'limite_acoes' using errcode = 'P0001'; end if;
  if p_festa is null or p_festa not in ('natal', 'anoNovo', 'pascoa', 'maes', 'pais', 'criancas', 'trabalhador', 'junina')
     or p_ano is null or p_ano not between v_ano and v_ano + 1 or p_desligar is null then
    raise exception 'dados_invalidos' using errcode = 'P0001';
  end if;
  if p_desligar then
    insert into public.festivo_desligado (festa, ano, desligado_por) values (p_festa, p_ano, v_ator) on conflict do nothing;
  else
    delete from public.festivo_desligado where festa = p_festa and ano = p_ano;
  end if;
  perform private.registrar_auditoria(v_ator, case when p_desligar then 'festivo_desligado' else 'festivo_religado' end,
                                      'festivo', p_festa || ':' || p_ano, null, jsonb_build_object('festa', p_festa, 'ano', p_ano));
end;
$$;
revoke all on function public.admin_festivo_desligar(text, integer, boolean) from public, anon;
grant execute on function public.admin_festivo_desligar(text, integer, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Escrita (admin com 2FA): criar e remover datas extras
-- ---------------------------------------------------------------------------
create function public.admin_festivo_extra_criar(p_nome text, p_saudacao text, p_paleta text, p_inicio date, p_fim date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ator uuid := auth.uid();
  v_hoje date := private.agenda_hoje();
  v_nome text := btrim(coalesce(p_nome, ''));
  v_saud text := nullif(btrim(coalesce(p_saudacao, '')), '');
  v_id uuid;
begin
  if not private.eh_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('festivo_admin', 40) then raise exception 'limite_acoes' using errcode = 'P0001'; end if;
  -- Texto simples, uma linha, sem marcas de HTML; sem cor livre: só paletas aprovadas.
  if not private.agenda_linha_ok(v_nome, 40) or v_nome ~ '[<>]'
     or (v_saud is not null and (not private.agenda_linha_ok(v_saud, 60) or v_saud ~ '[<>]'))
     or p_paleta is null or p_paleta not in ('natal', 'anoNovo', 'pascoa', 'maes', 'pais', 'criancas', 'trabalhador', 'junina')
     or p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 13 then
    raise exception 'dados_invalidos' using errcode = 'P0001';
  end if;
  if p_inicio < v_hoje then raise exception 'inicio_no_passado' using errcode = 'P0001'; end if;
  if p_inicio > v_hoje + 366 then raise exception 'dados_invalidos' using errcode = 'P0001'; end if;
  if (select count(*) from public.festivo_extra e where e.fim >= v_hoje) >= 24 then raise exception 'limite_extras' using errcode = 'P0001'; end if;
  insert into public.festivo_extra (nome, saudacao, paleta, inicio, fim, criado_por)
  values (v_nome, v_saud, p_paleta, p_inicio, p_fim, v_ator) returning id into v_id;
  perform private.registrar_auditoria(v_ator, 'festivo_extra_criado', 'festivo', v_id::text, null,
                                      jsonb_build_object('nome', v_nome, 'paleta', p_paleta, 'inicio', p_inicio, 'fim', p_fim, 'com_saudacao', v_saud is not null));
  return v_id;
end;
$$;
revoke all on function public.admin_festivo_extra_criar(text, text, text, date, date) from public, anon;
grant execute on function public.admin_festivo_extra_criar(text, text, text, date, date) to authenticated;

create function public.admin_festivo_extra_remover(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ator uuid := auth.uid(); v_nome text;
begin
  if not private.eh_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('festivo_admin', 40) then raise exception 'limite_acoes' using errcode = 'P0001'; end if;
  delete from public.festivo_extra where id = p_id returning nome into v_nome;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0001'; end if;
  perform private.registrar_auditoria(v_ator, 'festivo_extra_removido', 'festivo', p_id::text, null, jsonb_build_object('nome', v_nome));
end;
$$;
revoke all on function public.admin_festivo_extra_remover(uuid) from public, anon;
grant execute on function public.admin_festivo_extra_remover(uuid) to authenticated;
