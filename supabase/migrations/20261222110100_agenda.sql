-- Ticket 49a: Agenda Diária e Agenda Especial (comunicado interno da empresa, 30 dias de guarda).
-- Tabelas fechadas: RLS ligada, nenhuma política e nenhum privilégio para anon/authenticated. Tudo passa por funções
-- security definer com search_path vazio, que conferem o chamador dentro delas. O cliente nunca decide permissão,
-- gabarito nem contador. O gabarito do quiz mora numa tabela à parte e só sai depois que a pessoa responde.
-- Arquivos (PDF original e fotos da Especial) não existem nesta migration: entram nos tickets 49c/49e, com o balde e a
-- limpeza do arquivo. Aqui a limpeza (agenda_limpar) só apaga linhas, e já leva avisos e respostas em cascata.

-- ---------------------------------------------------------------------------
-- Auxiliares (private)
-- ---------------------------------------------------------------------------
create function private.agenda_hoje() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Texto simples: sem caracteres de controle (exceto tabulação e quebra de linha) e sem marcas de inversão de leitura.
create function private.agenda_texto_ok(p text, p_max integer, p_min integer default 1) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) between p_min and p_max
         and p !~ '[\x01-\x08\x0b-\x1f\x7f]' and p !~ '[\u202a-\u202e\u2066-\u2069]';
$$;

create function private.agenda_linha_ok(p text, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select private.agenda_texto_ok(p, p_max) and p !~ '[\n\t]';
$$;

-- Forma do conteúdo dos blocos (texto simples, nunca HTML; a interface só escapa e desenha por componentes).
create function private.agenda_bloco_valido(p_tipo text, p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v jsonb;
  v2 jsonb;
  n integer;
  ncol integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  if p_tipo = 'paragrafo' then
    return not exists (select 1 from jsonb_object_keys(p) k where k <> 'texto')
       and jsonb_typeof(p -> 'texto') = 'string' and private.agenda_texto_ok(p ->> 'texto', 4000);
  elsif p_tipo = 'titulo' then
    return not exists (select 1 from jsonb_object_keys(p) k where k not in ('texto', 'nivel'))
       and jsonb_typeof(p -> 'texto') = 'string' and private.agenda_linha_ok(p ->> 'texto', 160)
       and (p -> 'nivel' is null or (jsonb_typeof(p -> 'nivel') = 'number' and (p ->> 'nivel') in ('2', '3')));
  elsif p_tipo = 'lista' then
    if not exists (select 1 from jsonb_object_keys(p) k where k = 'itens') or exists (select 1 from jsonb_object_keys(p) k where k <> 'itens') then return false; end if;
    if jsonb_typeof(p -> 'itens') <> 'array' then return false; end if;
    n := jsonb_array_length(p -> 'itens');
    if n not between 1 and 30 then return false; end if;
    for v in select e from jsonb_array_elements(p -> 'itens') e loop
      if jsonb_typeof(v) <> 'string' or not private.agenda_texto_ok(v #>> '{}', 600) then return false; end if;
    end loop;
    return true;
  elsif p_tipo = 'tabela' then
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('colunas', 'linhas')) then return false; end if;
    if jsonb_typeof(p -> 'colunas') is distinct from 'array' or jsonb_typeof(p -> 'linhas') is distinct from 'array' then return false; end if;
    ncol := jsonb_array_length(p -> 'colunas');
    if ncol not between 2 and 4 or jsonb_array_length(p -> 'linhas') not between 1 and 40 then return false; end if;
    for v in select e from jsonb_array_elements(p -> 'colunas') e loop
      if jsonb_typeof(v) <> 'string' or not private.agenda_linha_ok(v #>> '{}', 80) then return false; end if;
    end loop;
    for v in select e from jsonb_array_elements(p -> 'linhas') e loop
      if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) <> ncol then return false; end if;
      for v2 in select e from jsonb_array_elements(v) e loop
        if jsonb_typeof(v2) <> 'string' or not private.agenda_texto_ok(v2 #>> '{}', 800, 0) then return false; end if;
      end loop;
    end loop;
    return true;
  elsif p_tipo = 'indicadores' then
    if exists (select 1 from jsonb_object_keys(p) k where k <> 'itens') or jsonb_typeof(p -> 'itens') is distinct from 'array' then return false; end if;
    if jsonb_array_length(p -> 'itens') not between 1 and 8 then return false; end if;
    for v in select e from jsonb_array_elements(p -> 'itens') e loop
      if jsonb_typeof(v) <> 'object' or exists (select 1 from jsonb_object_keys(v) k where k not in ('rotulo', 'valor')) then return false; end if;
      if jsonb_typeof(v -> 'rotulo') is distinct from 'string' or not private.agenda_linha_ok(v ->> 'rotulo', 80) then return false; end if;
      if jsonb_typeof(v -> 'valor') is distinct from 'string' or not private.agenda_linha_ok(v ->> 'valor', 40) then return false; end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.agenda_editor (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  concedido_por uuid references public.perfil (id) on delete set null,
  concedido_em timestamptz not null default now()
);
alter table public.agenda_editor enable row level security;
revoke all on public.agenda_editor from public, anon, authenticated;
create index agenda_editor_concedido_por_idx on public.agenda_editor (concedido_por) where concedido_por is not null;

create table public.agenda_edicao (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('diaria', 'especial')),
  data date not null,
  titulo text not null check (private.agenda_linha_ok(titulo, 160)),
  subtitulo text check (subtitulo is null or private.agenda_linha_ok(subtitulo, 240)),
  estado text not null default 'rascunho' check (estado in ('rascunho', 'publicada')),
  criada_por uuid references public.perfil (id) on delete set null,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  publicada_por uuid references public.perfil (id) on delete set null,
  publicada_em timestamptz,
  -- 30 dias de guarda contados pela data da edição, no horário de Brasília (00:00 do 31º dia).
  expira_em timestamptz not null,
  check ((estado = 'publicada') = (publicada_em is not null))
);
alter table public.agenda_edicao enable row level security;
revoke all on public.agenda_edicao from public, anon, authenticated;
-- Uma Agenda Diária publicada por data (a Especial pode ter várias).
create unique index agenda_diaria_data_uq on public.agenda_edicao (data) where tipo = 'diaria' and estado = 'publicada';
create index agenda_edicao_lista_idx on public.agenda_edicao (data desc, publicada_em desc) where estado = 'publicada';
create index agenda_edicao_limpeza_idx on public.agenda_edicao (expira_em);
create index agenda_edicao_data_idx on public.agenda_edicao (data);
create index agenda_edicao_criada_por_idx on public.agenda_edicao (criada_por) where criada_por is not null;
create index agenda_edicao_publicada_por_idx on public.agenda_edicao (publicada_por) where publicada_por is not null;

create table public.agenda_item (
  id uuid primary key default gen_random_uuid(),
  edicao_id uuid not null references public.agenda_edicao (id) on delete cascade,
  secao text not null check (secao in ('clipping', 'saude', 'outros')),
  ordem integer not null check (ordem between 0 and 199),
  titulo text not null check (private.agenda_linha_ok(titulo, 300)),
  fonte text check (fonte is null or private.agenda_linha_ok(fonte, 120)),
  resumo text check (resumo is null or private.agenda_texto_ok(resumo, 1500)),
  -- Só https do Núcleo (domínio exato, sem porta nem credenciais); qualquer outro endereço vira item sem link.
  link text check (link is null or (char_length(link) <= 500 and link ~ '^https://nucleo\.grupocriar\.com\.br/[A-Za-z0-9._~:/?#@!$&''()*+,;=%\[\]-]*$')),
  destaque boolean not null default false,
  unique (edicao_id, ordem)
);
alter table public.agenda_item enable row level security;
revoke all on public.agenda_item from public, anon, authenticated;

create table public.agenda_bloco (
  id uuid primary key default gen_random_uuid(),
  edicao_id uuid not null references public.agenda_edicao (id) on delete cascade,
  secao text not null check (secao in ('hoje', 'corpo')),
  ordem integer not null check (ordem between 0 and 99),
  tipo text not null check (tipo in ('paragrafo', 'titulo', 'lista', 'tabela', 'indicadores')),
  conteudo jsonb not null,
  check (private.agenda_bloco_valido(tipo, conteudo)),
  unique (edicao_id, ordem)
);
alter table public.agenda_bloco enable row level security;
revoke all on public.agenda_bloco from public, anon, authenticated;

create table public.agenda_quiz (
  edicao_id uuid primary key references public.agenda_edicao (id) on delete cascade,
  pergunta text not null check (private.agenda_texto_ok(pergunta, 500)),
  alternativas text[] not null check (
    array_ndims(alternativas) = 1 and cardinality(alternativas) between 2 and 6
    and private.agenda_linha_ok(alternativas[1], 300) and private.agenda_linha_ok(alternativas[2], 300)
    and (cardinality(alternativas) < 3 or private.agenda_linha_ok(alternativas[3], 300))
    and (cardinality(alternativas) < 4 or private.agenda_linha_ok(alternativas[4], 300))
    and (cardinality(alternativas) < 5 or private.agenda_linha_ok(alternativas[5], 300))
    and (cardinality(alternativas) < 6 or private.agenda_linha_ok(alternativas[6], 300))
  ),
  explicacao text check (explicacao is null or private.agenda_texto_ok(explicacao, 600))
);
alter table public.agenda_quiz enable row level security;
revoke all on public.agenda_quiz from public, anon, authenticated;

-- Gabarito à parte: nenhuma consulta de membro chega aqui (sem política e sem privilégio); só a função de responder lê.
create table public.agenda_quiz_gabarito (
  edicao_id uuid primary key references public.agenda_quiz (edicao_id) on update cascade on delete cascade,
  correta smallint not null check (correta between 0 and 5)
);
alter table public.agenda_quiz_gabarito enable row level security;
revoke all on public.agenda_quiz_gabarito from public, anon, authenticated;

create table public.agenda_quiz_resposta (
  edicao_id uuid not null references public.agenda_edicao (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  escolhida smallint not null check (escolhida between 0 and 5),
  correta boolean not null,
  respondida_em timestamptz not null default now(),
  primary key (edicao_id, perfil_id)
);
alter table public.agenda_quiz_resposta enable row level security;
revoke all on public.agenda_quiz_resposta from public, anon, authenticated;
create index agenda_quiz_resposta_perfil_idx on public.agenda_quiz_resposta (perfil_id);

-- Placar pessoal: só dois números, mantidos até a conta ser excluída. Sem ranking.
create table public.agenda_placar (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  respondidas integer not null default 0 check (respondidas >= 0),
  acertos integer not null default 0 check (acertos >= 0 and acertos <= respondidas)
);
alter table public.agenda_placar enable row level security;
revoke all on public.agenda_placar from public, anon, authenticated;

-- Aviso no sino ao publicar (apaga junto com a edição). Sem push: o gatilho de push só olha os tipos antigos.
alter table public.notificacao add column agenda_id uuid references public.agenda_edicao (id) on delete cascade;
create index notificacao_agenda_idx on public.notificacao (agenda_id) where agenda_id is not null;

-- ---------------------------------------------------------------------------
-- Permissão
-- ---------------------------------------------------------------------------
-- Editor da Agenda = permissão avulsa concedida pelo admin, ou o próprio admin (que exige 2FA). Sempre conferida aqui.
create function private.agenda_pode_editar() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo())
     and ((select private.eh_admin())
          or exists (select 1 from public.agenda_editor e where e.perfil_id = (select auth.uid())));
$$;

create function private.agenda_exigir_editor() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.agenda_pode_editar() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

create function private.agenda_exigir_membro() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

-- Monta a edição inteira em JSON. Com p_editor, inclui o gabarito (só para editor/admin); para o membro, a resposta
-- correta e a explicação aparecem apenas depois que ele respondeu.
create function private.agenda_montar(p_id uuid, p_uid uuid, p_editor boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.agenda_edicao;
  v_quiz jsonb;
  v_resp public.agenda_quiz_resposta;
  v_q public.agenda_quiz;
  v_gab smallint;
begin
  select * into v from public.agenda_edicao e where e.id = p_id;
  if not found then return null; end if;
  select * into v_q from public.agenda_quiz q where q.edicao_id = p_id;
  if found then
    select g.correta into v_gab from public.agenda_quiz_gabarito g where g.edicao_id = p_id;
    select * into v_resp from public.agenda_quiz_resposta r where r.edicao_id = p_id and r.perfil_id = p_uid;
    v_quiz := jsonb_build_object('pergunta', v_q.pergunta, 'alternativas', to_jsonb(v_q.alternativas));
    if v_resp.edicao_id is not null then
      v_quiz := v_quiz || jsonb_build_object('resposta', jsonb_build_object(
        'escolhida', v_resp.escolhida, 'acertou', v_resp.correta, 'correta', v_gab, 'explicacao', v_q.explicacao));
    end if;
    if p_editor then
      v_quiz := v_quiz || jsonb_build_object('correta', v_gab, 'explicacao', v_q.explicacao);
    end if;
  end if;
  return jsonb_build_object(
    'id', v.id, 'tipo', v.tipo, 'data', v.data, 'titulo', v.titulo, 'subtitulo', v.subtitulo,
    'estado', v.estado, 'publicada_em', v.publicada_em, 'atualizada_em', v.atualizada_em,
    'blocos', coalesce((select jsonb_agg(jsonb_build_object('secao', b.secao, 'tipo', b.tipo, 'conteudo', b.conteudo) order by b.ordem)
                          from public.agenda_bloco b where b.edicao_id = v.id), '[]'::jsonb),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('secao', i.secao, 'titulo', i.titulo, 'fonte', i.fonte,
                                                           'resumo', i.resumo, 'link', i.link, 'destaque', i.destaque) order by i.ordem)
                         from public.agenda_item i where i.edicao_id = v.id), '[]'::jsonb),
    'quiz', v_quiz
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura (membros)
-- ---------------------------------------------------------------------------
create function public.agenda_sou_editor() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return auth.uid() is not null and private.agenda_pode_editar();
end;
$$;

-- Edições publicadas e dentro da guarda, da mais nova para a mais antiga.
create function public.agenda_listar(p_tipo text default null)
returns table (id uuid, tipo text, data date, titulo text, subtitulo text, publicada_em timestamptz, tem_quiz boolean, respondida boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.agenda_exigir_membro();
  if p_tipo is not null and p_tipo not in ('diaria', 'especial') then raise exception 'tipo_invalido'; end if;
  return query
  select e.id, e.tipo, e.data, e.titulo, e.subtitulo, e.publicada_em,
         exists (select 1 from public.agenda_quiz q where q.edicao_id = e.id),
         exists (select 1 from public.agenda_quiz_resposta r where r.edicao_id = e.id and r.perfil_id = auth.uid())
    from public.agenda_edicao e
   where e.estado = 'publicada' and e.expira_em > now() and (p_tipo is null or e.tipo = p_tipo)
   order by e.data desc, e.publicada_em desc, e.id desc
   limit 90;
end;
$$;

-- Edições de hoje (horário de Brasília), para o cartão do feed. A Diária vem antes da Especial.
create function public.agenda_hoje()
returns table (id uuid, tipo text, data date, titulo text, subtitulo text, secoes text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.agenda_exigir_membro();
  return query
  select e.id, e.tipo, e.data, e.titulo, e.subtitulo,
         array_remove(array[
           case when exists (select 1 from public.agenda_bloco b where b.edicao_id = e.id and b.secao = 'hoje') then 'hoje' end,
           case when exists (select 1 from public.agenda_item i where i.edicao_id = e.id and i.secao = 'clipping') then 'clipping' end,
           case when exists (select 1 from public.agenda_item i where i.edicao_id = e.id and i.secao = 'saude') then 'saude' end,
           case when exists (select 1 from public.agenda_quiz q where q.edicao_id = e.id) then 'quiz' end
         ], null)
    from public.agenda_edicao e
   where e.estado = 'publicada' and e.expira_em > now() and e.data = private.agenda_hoje()
   order by (e.tipo = 'diaria') desc, e.publicada_em desc, e.id desc
   limit 5;
end;
$$;

create function public.agenda_obter(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.agenda_exigir_membro();
  if not exists (select 1 from public.agenda_edicao e where e.id = p_id and e.estado = 'publicada' and e.expira_em > now()) then
    raise exception 'edicao_nao_encontrada';
  end if;
  return private.agenda_montar(p_id, auth.uid(), false);
end;
$$;

create function public.agenda_meu_placar() returns table (respondidas integer, acertos integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.agenda_exigir_membro();
  return query
  select coalesce(p.respondidas, 0), coalesce(p.acertos, 0)
    from (select 1) x left join public.agenda_placar p on p.perfil_id = auth.uid();
end;
$$;

-- Responde ao quiz. Uma resposta por pessoa (chave primária); a segunda chamada, mesmo de outra aba, só devolve a
-- primeira e não mexe no placar. A correção e o placar são do banco.
create function public.agenda_responder_quiz(p_edicao uuid, p_escolha integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_q public.agenda_quiz;
  v_gab smallint;
  v_ins integer;
  v_resp public.agenda_quiz_resposta;
  v_placar public.agenda_placar;
  v_ja boolean := false;
begin
  perform private.agenda_exigir_membro();
  if not private.consumir_limite('agenda_quiz', 20) then raise exception 'limite_acoes'; end if;
  select q.* into v_q
    from public.agenda_quiz q join public.agenda_edicao e on e.id = q.edicao_id
   where q.edicao_id = p_edicao and e.estado = 'publicada' and e.expira_em > now();
  if not found then raise exception 'quiz_indisponivel'; end if;
  if p_escolha is null or p_escolha < 0 or p_escolha >= cardinality(v_q.alternativas) then raise exception 'escolha_invalida'; end if;
  select g.correta into v_gab from public.agenda_quiz_gabarito g where g.edicao_id = p_edicao;
  if v_gab is null then raise exception 'quiz_indisponivel'; end if;

  insert into public.agenda_quiz_resposta (edicao_id, perfil_id, escolhida, correta)
  values (p_edicao, v_uid, p_escolha, p_escolha = v_gab)
  on conflict (edicao_id, perfil_id) do nothing
  returning 1 into v_ins;

  if v_ins is null then
    v_ja := true;
  else
    insert into public.agenda_placar as pl (perfil_id, respondidas, acertos)
    values (v_uid, 1, case when p_escolha = v_gab then 1 else 0 end)
    on conflict (perfil_id) do update
      set respondidas = pl.respondidas + 1, acertos = pl.acertos + case when p_escolha = v_gab then 1 else 0 end;
  end if;
  select * into v_resp from public.agenda_quiz_resposta r where r.edicao_id = p_edicao and r.perfil_id = v_uid;
  select * into v_placar from public.agenda_placar pl where pl.perfil_id = v_uid;
  return jsonb_build_object(
    'ja_respondida', v_ja, 'escolhida', v_resp.escolhida, 'acertou', v_resp.correta, 'correta', v_gab,
    'explicacao', v_q.explicacao, 'respondidas', v_placar.respondidas, 'acertos', v_placar.acertos);
end;
$$;

-- ---------------------------------------------------------------------------
-- Editor (permissão avulsa ou admin)
-- ---------------------------------------------------------------------------
create function public.agenda_criar_rascunho(p_tipo text, p_data date, p_titulo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_titulo text := nullif(btrim(coalesce(p_titulo, '')), '');
  v_id uuid;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_rascunho', 20) then raise exception 'limite_acoes'; end if;
  if p_tipo is null or p_tipo not in ('diaria', 'especial') then raise exception 'tipo_invalido'; end if;
  if p_data is null or p_data < private.agenda_hoje() - 29 or p_data > private.agenda_hoje() + 1 then raise exception 'data_invalida'; end if;
  if p_tipo = 'diaria' then v_titulo := coalesce(v_titulo, 'Agenda Diária'); end if;
  if v_titulo is null or not private.agenda_linha_ok(v_titulo, 160) then raise exception 'titulo_invalido'; end if;
  if (select count(*) from public.agenda_edicao e where e.criada_por = v_uid and e.estado = 'rascunho') >= 20 then raise exception 'limite_rascunhos'; end if;
  if (select count(*) from public.agenda_edicao e where e.data = p_data) >= 12 then raise exception 'limite_edicoes_dia'; end if;
  insert into public.agenda_edicao (tipo, data, titulo, criada_por, expira_em)
  values (p_tipo, p_data, v_titulo, v_uid, ((p_data + 30)::timestamp at time zone 'America/Sao_Paulo'))
  returning id into v_id;
  return v_id;
end;
$$;

-- Troca o conteúdo do rascunho inteiro (validação de forma e de tamanho no banco). Links fora do Núcleo são
-- descartados e contados. Devolve {links_descartados}.
create function public.agenda_salvar_rascunho(p_id uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.agenda_edicao;
  v_data date;
  v_titulo text;
  v_sub text;
  v_el jsonb;
  v_n bigint;
  v_q jsonb;
  v_alt text[];
  v_cor integer;
  v_desc integer := 0;
  v_link text;
  v_ordem integer := 0;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_salvar', 60) then raise exception 'limite_acoes'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or octet_length(p_dados::text) > 250000 then raise exception 'dados_invalidos'; end if;
  select * into v from public.agenda_edicao e where e.id = p_id and e.estado = 'rascunho' for update;
  if not found then raise exception 'edicao_invalida'; end if;

  begin
    v_data := coalesce((p_dados ->> 'data')::date, v.data);
    v_titulo := coalesce(nullif(btrim(p_dados ->> 'titulo'), ''), v.titulo);
    v_sub := nullif(btrim(coalesce(p_dados ->> 'subtitulo', '')), '');
    if v_data < private.agenda_hoje() - 29 or v_data > private.agenda_hoje() + 1 then raise exception 'data_invalida'; end if;
    if jsonb_typeof(coalesce(p_dados -> 'blocos', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_dados -> 'itens', '[]'::jsonb)) <> 'array' then
      raise exception 'dados_invalidos';
    end if;
    if jsonb_array_length(coalesce(p_dados -> 'blocos', '[]'::jsonb)) > 60 or jsonb_array_length(coalesce(p_dados -> 'itens', '[]'::jsonb)) > 120 then
      raise exception 'dados_invalidos';
    end if;
    if v.tipo = 'especial' and jsonb_array_length(coalesce(p_dados -> 'itens', '[]'::jsonb)) > 0 then raise exception 'dados_invalidos'; end if;
    if v.tipo = 'especial' and nullif(p_dados -> 'quiz', 'null'::jsonb) is not null then raise exception 'dados_invalidos'; end if;

    update public.agenda_edicao
       set data = v_data, titulo = v_titulo, subtitulo = v_sub, atualizada_em = now(),
           expira_em = ((v_data + 30)::timestamp at time zone 'America/Sao_Paulo')
     where id = p_id;
    delete from public.agenda_bloco where edicao_id = p_id;
    delete from public.agenda_item where edicao_id = p_id;
    delete from public.agenda_quiz where edicao_id = p_id;

    for v_el, v_n in select e, n from jsonb_array_elements(coalesce(p_dados -> 'blocos', '[]'::jsonb)) with ordinality as t(e, n) loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'dados_invalidos'; end if;
      if (v.tipo = 'diaria') <> ((v_el ->> 'secao') = 'hoje') then raise exception 'dados_invalidos'; end if;
      insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo)
      values (p_id, v_el ->> 'secao', v_n - 1, v_el ->> 'tipo', v_el -> 'conteudo');
    end loop;

    v_ordem := 0;
    for v_el in select e from jsonb_array_elements(coalesce(p_dados -> 'itens', '[]'::jsonb)) e loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'dados_invalidos'; end if;
      v_link := nullif(btrim(coalesce(v_el ->> 'link', '')), '');
      if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://nucleo\.grupocriar\.com\.br/[A-Za-z0-9._~:/?#@!$&''()*+,;=%\[\]-]*$') then
        v_link := null;
        v_desc := v_desc + 1;
      end if;
      insert into public.agenda_item (edicao_id, secao, ordem, titulo, fonte, resumo, link, destaque)
      values (p_id, v_el ->> 'secao', v_ordem, btrim(coalesce(v_el ->> 'titulo', '')),
              nullif(btrim(coalesce(v_el ->> 'fonte', '')), ''), nullif(btrim(coalesce(v_el ->> 'resumo', '')), ''),
              v_link, coalesce((v_el ->> 'destaque')::boolean, false));
      v_ordem := v_ordem + 1;
    end loop;

    v_q := nullif(p_dados -> 'quiz', 'null'::jsonb);
    if v_q is not null then
      if jsonb_typeof(v_q) <> 'object' or jsonb_typeof(v_q -> 'alternativas') is distinct from 'array' then raise exception 'dados_invalidos'; end if;
      select array_agg(btrim(a) order by n) into v_alt from jsonb_array_elements_text(v_q -> 'alternativas') with ordinality as t(a, n);
      v_cor := (v_q ->> 'correta')::integer;
      if v_cor is null or v_cor < 0 or v_cor >= cardinality(v_alt) then raise exception 'dados_invalidos'; end if;
      insert into public.agenda_quiz (edicao_id, pergunta, alternativas, explicacao)
      values (p_id, btrim(coalesce(v_q ->> 'pergunta', '')), v_alt, nullif(btrim(coalesce(v_q ->> 'explicacao', '')), ''));
      insert into public.agenda_quiz_gabarito (edicao_id, correta) values (p_id, v_cor);
    end if;
  exception
    when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow
         or not_null_violation or unique_violation or string_data_right_truncation or data_exception then
      raise exception 'dados_invalidos';
  end;
  return jsonb_build_object('links_descartados', v_desc);
end;
$$;

create function public.agenda_editor_listar()
returns table (id uuid, tipo text, data date, titulo text, estado text, atualizada_em timestamptz, publicada_em timestamptz, criada_por_nome text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.agenda_exigir_editor();
  return query
  select e.id, e.tipo, e.data, e.titulo, e.estado, e.atualizada_em, e.publicada_em, p.nome
    from public.agenda_edicao e left join public.perfil p on p.id = e.criada_por
   where e.expira_em > now()
   order by e.data desc, e.criada_em desc, e.id desc
   limit 100;
end;
$$;

create function public.agenda_editor_obter(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.agenda_exigir_editor();
  if not exists (select 1 from public.agenda_edicao e where e.id = p_id and e.expira_em > now()) then raise exception 'edicao_nao_encontrada'; end if;
  return private.agenda_montar(p_id, auth.uid(), true);
end;
$$;

-- Publica o rascunho. Diária em data já ocupada exige p_substituir = true: o conteúdo novo entra na edição que já
-- existe (mesmo id, mesmos avisos e respostas) e o placar é recalculado se o gabarito mudou.
create function public.agenda_publicar(p_id uuid, p_substituir boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.agenda_edicao;
  v_exist uuid;
  v_nitens integer;
  v_nblocos integer;
  v_texto text;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_publicar', 10) then raise exception 'limite_acoes'; end if;
  select * into v from public.agenda_edicao e where e.id = p_id and e.estado = 'rascunho' for update;
  if not found then raise exception 'edicao_invalida'; end if;
  if v.data < private.agenda_hoje() - 29 or v.data > private.agenda_hoje() + 1 then raise exception 'data_invalida'; end if;
  select count(*) into v_nitens from public.agenda_item i where i.edicao_id = p_id;
  select count(*) into v_nblocos from public.agenda_bloco b where b.edicao_id = p_id;
  if (v.tipo = 'diaria' and v_nitens + v_nblocos = 0) or (v.tipo = 'especial' and v_nblocos = 0) then raise exception 'edicao_vazia'; end if;

  if v.tipo = 'diaria' then
    select e.id into v_exist from public.agenda_edicao e
     where e.tipo = 'diaria' and e.estado = 'publicada' and e.data = v.data for update;
    if found then
      if p_substituir is not true then raise exception 'data_ocupada'; end if;
      delete from public.agenda_bloco where edicao_id = v_exist;
      delete from public.agenda_item where edicao_id = v_exist;
      delete from public.agenda_quiz where edicao_id = v_exist;
      update public.agenda_bloco set edicao_id = v_exist where edicao_id = p_id;
      update public.agenda_item set edicao_id = v_exist where edicao_id = p_id;
      -- O gabarito acompanha o quiz (FK com on update cascade).
      update public.agenda_quiz set edicao_id = v_exist where edicao_id = p_id;
      update public.agenda_edicao
         set titulo = v.titulo, subtitulo = v.subtitulo, publicada_por = v_uid, atualizada_em = now()
       where id = v_exist;
      if exists (select 1 from public.agenda_quiz q where q.edicao_id = v_exist) then
        -- Corrige as respostas já dadas contra o novo gabarito e ajusta os acertos de cada pessoa.
        with mudou as (
          update public.agenda_quiz_resposta r
             set correta = (r.escolhida = g.correta)
            from public.agenda_quiz_gabarito g
           where r.edicao_id = v_exist and g.edicao_id = v_exist and r.correta is distinct from (r.escolhida = g.correta)
          returning r.perfil_id, r.correta
        )
        update public.agenda_placar pl
           set acertos = greatest(0, pl.acertos + case when m.correta then 1 else -1 end)
          from mudou m where pl.perfil_id = m.perfil_id;
      else
        -- O quiz saiu da edição: as respostas dele deixam de existir e saem do placar.
        with apagou as (
          delete from public.agenda_quiz_resposta r where r.edicao_id = v_exist returning r.perfil_id, r.correta
        )
        update public.agenda_placar pl
           set respondidas = greatest(0, pl.respondidas - 1),
               acertos = greatest(0, pl.acertos - case when a.correta then 1 else 0 end)
          from apagou a where pl.perfil_id = a.perfil_id;
      end if;
      delete from public.agenda_edicao where id = p_id;
      perform private.registrar_auditoria(v_uid, 'agenda_substituida', 'agenda', v_exist::text, null,
                                          jsonb_build_object('tipo', v.tipo, 'data', v.data));
      return jsonb_build_object('id', v_exist, 'substituida', true);
    end if;
  end if;

  update public.agenda_edicao
     set estado = 'publicada', publicada_por = v_uid, publicada_em = now(), atualizada_em = now()
   where id = p_id;
  v_texto := case when v.tipo = 'diaria'
                  then 'Nova Agenda Diária: ' || to_char(v.data, 'DD/MM/YYYY')
                  else left('Nova Agenda Especial: ' || v.titulo, 300) end;
  insert into public.notificacao (destinatario_id, tipo, texto, agenda_id)
  select p.id, 'agenda', v_texto, p_id from public.perfil p where p.status = 'ativo' and p.id <> v_uid;
  perform private.registrar_auditoria(v_uid, 'agenda_publicada', 'agenda', p_id::text, null,
                                      jsonb_build_object('tipo', v.tipo, 'data', v.data));
  return jsonb_build_object('id', p_id, 'substituida', false);
end;
$$;

create function public.agenda_excluir(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.agenda_edicao;
begin
  perform private.agenda_exigir_editor();
  select * into v from public.agenda_edicao e where e.id = p_id for update;
  if not found then raise exception 'edicao_nao_encontrada'; end if;
  delete from public.agenda_edicao where id = p_id;
  perform private.registrar_auditoria(auth.uid(), 'agenda_excluida', 'agenda', p_id::text, null,
                                      jsonb_build_object('tipo', v.tipo, 'data', v.data, 'estado', v.estado));
end;
$$;

-- ---------------------------------------------------------------------------
-- Administração das permissões (só admin com 2FA)
-- ---------------------------------------------------------------------------
create function public.agenda_conceder_editor(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil;
begin
  perform private.exigir_admin();
  select * into v from public.perfil p where p.id = p_perfil;
  if not found or v.status <> 'ativo' or v.papel <> 'membro' then raise exception 'acao_nao_permitida'; end if;
  insert into public.agenda_editor (perfil_id, concedido_por) values (p_perfil, auth.uid()) on conflict do nothing;
  if found then
    perform private.registrar_auditoria(auth.uid(), 'agenda_editor_concedido', 'perfil', p_perfil::text);
  end if;
end;
$$;

create function public.agenda_revogar_editor(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  delete from public.agenda_editor where perfil_id = p_perfil;
  if found then
    perform private.registrar_auditoria(auth.uid(), 'agenda_editor_revogado', 'perfil', p_perfil::text);
  end if;
end;
$$;

create function public.agenda_listar_editores() returns table (perfil_id uuid, usuario text, nome text, concedido_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.exigir_admin();
  return query
  select e.perfil_id, p.usuario, p.nome, e.concedido_em
    from public.agenda_editor e join public.perfil p on p.id = e.perfil_id
   order by p.nome, e.perfil_id
   limit 200;
end;
$$;

-- ---------------------------------------------------------------------------
-- Limpeza (30 dias) e exclusão de conta
-- ---------------------------------------------------------------------------
-- Apaga de verdade as edições vencidas; itens, blocos, quiz, gabarito, respostas e avisos saem em cascata.
-- O placar (dois números) permanece até a conta ser excluída.
create function private.agenda_limpar() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  delete from public.agenda_edicao where expira_em <= now();
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Anonimizar um membro (admin_anonimizar) apaga respostas, placar e permissão de editor dele.
create function private.agenda_limpar_dados_membro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.agenda_quiz_resposta where perfil_id = new.id;
  delete from public.agenda_placar where perfil_id = new.id;
  delete from public.agenda_editor where perfil_id = new.id;
  return null;
end;
$$;
create trigger perfil_agenda_anonimizado after update of anonimizado_em on public.perfil
  for each row when (old.anonimizado_em is null and new.anonimizado_em is not null)
  execute function private.agenda_limpar_dados_membro();

select cron.schedule('limpar-agenda', '23 6 * * *', 'select private.agenda_limpar()');

-- ---------------------------------------------------------------------------
-- Avisos: a listagem passa a devolver o id da edição (a coluna nova no fim não quebra o app Android, que ignora chaves novas)
-- ---------------------------------------------------------------------------
drop function public.listar_notificacoes(timestamptz, uuid, integer);
create function public.listar_notificacoes(
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, tipo public.tipo_notificacao, qtd integer, criado_em timestamptz, lida boolean,
  ator_usuario text, ator_nome text, post_id uuid, post_trecho text, comentario_trecho text, texto text, agenda_id uuid
)
language sql stable security invoker set search_path = '' as $$
  select n.id, n.tipo, n.qtd, n.criado_em, n.lida_em is not null,
         a.usuario, a.nome, n.post_id, left(p.texto, 80), left(c.texto, 100), n.texto, n.agenda_id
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

-- ---------------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------------
revoke all on function
  private.agenda_hoje(), private.agenda_texto_ok(text, integer, integer), private.agenda_linha_ok(text, integer),
  private.agenda_bloco_valido(text, jsonb), private.agenda_pode_editar(), private.agenda_exigir_editor(),
  private.agenda_exigir_membro(), private.agenda_montar(uuid, uuid, boolean), private.agenda_limpar(),
  private.agenda_limpar_dados_membro()
  from public, anon, authenticated;
-- As restrições CHECK chamam estas ao gravar; como o gravador é sempre uma função do banco (dono), basta o dono executar.

revoke all on function
  public.agenda_sou_editor(), public.agenda_listar(text), public.agenda_hoje(), public.agenda_obter(uuid),
  public.agenda_meu_placar(), public.agenda_responder_quiz(uuid, integer),
  public.agenda_criar_rascunho(text, date, text), public.agenda_salvar_rascunho(uuid, jsonb),
  public.agenda_editor_listar(), public.agenda_editor_obter(uuid), public.agenda_publicar(uuid, boolean),
  public.agenda_excluir(uuid), public.agenda_conceder_editor(uuid), public.agenda_revogar_editor(uuid),
  public.agenda_listar_editores(), public.listar_notificacoes(timestamptz, uuid, integer)
  from public, anon;
grant execute on function
  public.agenda_sou_editor(), public.agenda_listar(text), public.agenda_hoje(), public.agenda_obter(uuid),
  public.agenda_meu_placar(), public.agenda_responder_quiz(uuid, integer),
  public.agenda_criar_rascunho(text, date, text), public.agenda_salvar_rascunho(uuid, jsonb),
  public.agenda_editor_listar(), public.agenda_editor_obter(uuid), public.agenda_publicar(uuid, boolean),
  public.agenda_excluir(uuid), public.agenda_conceder_editor(uuid), public.agenda_revogar_editor(uuid),
  public.agenda_listar_editores(), public.listar_notificacoes(timestamptz, uuid, integer)
  to authenticated;
