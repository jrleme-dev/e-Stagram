-- Ticket 50a e 50b: Eventos da empresa (banco e disparo dos lembretes).
-- Público é sempre "todos os membros ativos" (grupos, setor e pessoas selecionadas ficaram fora; `perfil.setor` é texto livre
-- e nunca vira regra de acesso). Só quem tem a permissão avulsa "organizador de eventos" cria evento; o criador e o admin
-- editam e cancelam; só o admin remove. Não há confirmação de presença: cada pessoa escolhe, por evento, se quer ser lembrada
-- "na véspera (17h)" e/ou "no dia (1 hora antes; dia inteiro: 8h)". Ninguém vê quem marcou lembrete, só o total.
-- Cada evento cria um post no feed Geral (a capa é a imagem do post). Retenção: 30 dias depois que o evento termina
-- (cancelado: 7 dias depois do cancelamento), com exclusão física feita por pg_cron.
-- Tabelas de escrita ficam fechadas: tudo passa por funções security definer com search_path vazio que conferem o chamador.
-- O cliente nunca decide permissão, limite nem contador.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.evento_organizador (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  concedido_por uuid references public.perfil (id) on delete set null,
  concedido_em timestamptz not null default now()
);
alter table public.evento_organizador enable row level security;
revoke all on public.evento_organizador from public, anon, authenticated;
create index evento_organizador_concedido_por_idx on public.evento_organizador (concedido_por) where concedido_por is not null;

create table public.evento (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 3 and 120),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  inicio timestamptz not null,
  fim timestamptz,
  dia_inteiro boolean not null default false,
  -- Fim efetivo: sem fim, termina no início; dia inteiro termina à meia-noite depois do último dia (exclusivo).
  termina_em timestamptz not null,
  "local" text not null check (char_length("local") between 2 and 120),
  link text check (link is null or char_length(link) <= 300),
  estado text not null default 'ativo' check (estado in ('ativo', 'cancelado')),
  cancelado_em timestamptz,
  cancelado_por uuid references public.perfil (id) on delete set null,
  criado_por uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  total_lembretes integer not null default 0 check (total_lembretes >= 0),
  -- Até quando o post aparece no feed Geral e até quando o evento existe (calculados pelo gatilho abaixo).
  no_feed_ate timestamptz not null,
  expira_em timestamptz not null,
  -- Aviso de mudança (no máximo um a cada 30 min por evento; mudanças no meio tempo viram um só aviso).
  mudanca_em timestamptz,
  aviso_mudanca_em timestamptz,
  check ((estado = 'cancelado') = (cancelado_em is not null)),
  check (fim is null or fim >= inicio)
);
alter table public.evento enable row level security;
create index evento_inicio_idx on public.evento (inicio, id);
create index evento_expira_idx on public.evento (expira_em);
create index evento_criado_por_idx on public.evento (criado_por, criado_em) where criado_por is not null;
create index evento_cancelado_por_idx on public.evento (cancelado_por) where cancelado_por is not null;
create index evento_mudanca_idx on public.evento (mudanca_em) where mudanca_em is not null;

create table public.evento_lembrete (
  evento_id uuid not null references public.evento (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  na_vespera boolean not null default false,
  no_dia boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (evento_id, perfil_id),
  check (na_vespera or no_dia)
);
alter table public.evento_lembrete enable row level security;
create index evento_lembrete_perfil_idx on public.evento_lembrete (perfil_id, evento_id);

-- Registro do que já foi avisado (idempotência do disparo: o mesmo lembrete nunca sai duas vezes).
create table public.evento_aviso (
  evento_id uuid not null references public.evento (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  tipo text not null check (tipo in ('vespera', 'no_dia')),
  instante timestamptz not null,
  criado_em timestamptz not null default now(),
  primary key (evento_id, perfil_id, tipo, instante)
);
alter table public.evento_aviso enable row level security;
revoke all on public.evento_aviso from public, anon, authenticated;
create index evento_aviso_perfil_idx on public.evento_aviso (perfil_id);

-- O post do evento no feed e o aviso no sino apontam para o evento (saem em cascata junto com ele).
alter table public.post add column evento_id uuid unique references public.evento (id) on delete cascade;
alter table public.notificacao add column evento_id uuid references public.evento (id) on delete cascade;
create index notificacao_evento_idx on public.notificacao (evento_id) where evento_id is not null;

-- Os membros leem o evento direto (o feed, que roda com a permissão de quem chama, junta com ele). Só colunas públicas.
create policy evento_select on public.evento for select to authenticated
  using ((select private.membro_ativo()) and expira_em > now());
revoke all on public.evento from public, anon, authenticated;
grant select (id, titulo, descricao, inicio, fim, dia_inteiro, termina_em, "local", link, estado, cancelado_em, no_feed_ate, expira_em)
  on public.evento to authenticated;

-- Cada pessoa lê só os próprios lembretes (a tela mostra o botão "Lembrete ativo").
create policy evento_lembrete_select on public.evento_lembrete for select to authenticated
  using (perfil_id = (select auth.uid()));
revoke all on public.evento_lembrete from public, anon, authenticated;
grant select (evento_id, perfil_id, na_vespera, no_dia) on public.evento_lembrete to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------------
-- Prazos do evento: calculados sempre no banco.
create function private.evento_prazos() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estado = 'cancelado' then
    new.no_feed_ate := least(new.termina_em, new.cancelado_em + interval '7 days');
    new.expira_em := least(new.termina_em + interval '30 days', new.cancelado_em + interval '7 days');
  else
    new.no_feed_ate := new.termina_em;
    new.expira_em := new.termina_em + interval '30 days';
  end if;
  return new;
end;
$$;
create trigger evento_prazos before insert or update on public.evento
  for each row execute function private.evento_prazos();

-- Total de pessoas com lembrete (uma pessoa com as duas opções conta uma vez; a linha só existe se há alguma opção).
create function private.evento_lembrete_contar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.evento set total_lembretes = total_lembretes + 1 where id = new.evento_id;
  else
    update public.evento set total_lembretes = greatest(total_lembretes - 1, 0) where id = old.evento_id;
  end if;
  return null;
end;
$$;
create trigger evento_lembrete_contar after insert or delete on public.evento_lembrete
  for each row execute function private.evento_lembrete_contar();

-- O post de um evento só muda por dentro das funções de evento (editar_post e remover_post do autor são recusados).
create function private.post_evento_protegido() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('estagram.evento_interno', true), '') <> 'on'
     and (new.texto is distinct from old.texto or new.removido_em is distinct from old.removido_em
          or new.evento_id is distinct from old.evento_id or new.autor_id is distinct from old.autor_id) then
    raise exception 'post_de_evento';
  end if;
  return new;
end;
$$;
create trigger post_evento_protegido before update on public.post
  for each row when (old.evento_id is not null) execute function private.post_evento_protegido();

-- ---------------------------------------------------------------------------
-- Auxiliares (private)
-- ---------------------------------------------------------------------------
-- Instante em que o lembrete deve sair: véspera = 17h do dia anterior; no dia = 1 hora antes (dia inteiro: 8h do dia).
create function private.evento_instante(p_inicio timestamptz, p_dia_inteiro boolean, p_tipo text) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when p_tipo = 'vespera' then (((p_inicio at time zone 'America/Sao_Paulo')::date - 1) + time '17:00') at time zone 'America/Sao_Paulo'
    when p_dia_inteiro then ((p_inicio at time zone 'America/Sao_Paulo')::date + time '08:00') at time zone 'America/Sao_Paulo'
    else p_inicio - interval '1 hour'
  end;
$$;

-- Datas: valida e normaliza. Dia inteiro vale por dia (fuso de Brasília); fim opcional.
create function private.evento_normalizar(
  p_inicio timestamptz, p_fim timestamptz, p_dia_inteiro boolean,
  out o_inicio timestamptz, out o_fim timestamptz, out o_termina timestamptz
) language plpgsql stable set search_path = '' as $$
declare d1 date; d2 date; v_fim timestamptz;
begin
  if p_inicio is null or p_dia_inteiro is null then raise exception 'datas_invalidas'; end if;
  if p_dia_inteiro then
    d1 := (p_inicio at time zone 'America/Sao_Paulo')::date;
    o_inicio := d1::timestamp at time zone 'America/Sao_Paulo';
    if p_fim is not null then
      d2 := (p_fim at time zone 'America/Sao_Paulo')::date;
      if d2 < d1 or d2 - d1 > 30 then raise exception 'datas_invalidas'; end if;
      o_fim := d2::timestamp at time zone 'America/Sao_Paulo';
    else
      d2 := d1;
      o_fim := null;
    end if;
    o_termina := (d2 + 1)::timestamp at time zone 'America/Sao_Paulo';
  else
    o_inicio := date_trunc('minute', p_inicio);
    if p_fim is not null then
      v_fim := date_trunc('minute', p_fim);
      if v_fim <= o_inicio or v_fim - o_inicio > interval '30 days' then raise exception 'datas_invalidas'; end if;
      o_fim := v_fim;
      o_termina := v_fim;
    else
      o_fim := null;
      o_termina := o_inicio;
    end if;
  end if;
  if o_inicio > now() + interval '2 years' or o_inicio < now() - interval '1 year' then raise exception 'datas_invalidas'; end if;
  return;
end;
$$;

-- Campos de texto: tamanho, controle e marcas de inversão de leitura. Link só https, sem usuário@ e sem espaço.
create function private.evento_campos(
  p_titulo text, p_descricao text, p_local text, p_link text,
  out o_titulo text, out o_descricao text, out o_local text, out o_link text
) language plpgsql immutable set search_path = '' as $$
begin
  o_titulo := btrim(coalesce(p_titulo, ''));
  o_local := btrim(coalesce(p_local, ''));
  o_descricao := btrim(replace(coalesce(p_descricao, ''), E'\r\n', E'\n'));
  o_link := nullif(btrim(coalesce(p_link, '')), '');
  if not private.agenda_linha_ok(o_titulo, 120) or char_length(o_titulo) < 3 then raise exception 'titulo_invalido'; end if;
  if not private.agenda_linha_ok(o_local, 120) or char_length(o_local) < 2 then raise exception 'local_invalido'; end if;
  if o_descricao <> '' and not private.agenda_texto_ok(o_descricao, 2000) then raise exception 'descricao_invalida'; end if;
  if o_link is not null and (char_length(o_link) > 300
       or o_link !~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]<>"'']*)?$') then
    raise exception 'link_invalido';
  end if;
  return;
end;
$$;

-- Texto do post no feed: o app novo desenha o cartão; o app antigo mostra este texto simples.
create function private.evento_texto_post(p_titulo text, p_inicio timestamptz, p_dia_inteiro boolean, p_local text, p_estado text) returns text
language sql stable set search_path = '' as $$
  select left(
    case when p_estado = 'cancelado' then 'Evento cancelado: ' else 'Evento: ' end || p_titulo || ' · ' ||
    case when p_dia_inteiro then to_char(p_inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
         else to_char(p_inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI') end
    || ' · ' || p_local, 280);
$$;

-- Permissão de organizador: avulsa, concedida pelo admin. O admin só cria evento se também tiver a permissão.
create function private.evento_pode_criar() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo())
     and exists (select 1 from public.evento_organizador o where o.perfil_id = (select auth.uid()));
$$;

create function private.evento_exigir_organizador() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.evento_pode_criar() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

create function private.evento_exigir_membro() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

-- Trava o evento para editar/cancelar: o criador (membro ativo) ou o admin (com 2FA). Mesmo depois de perder a
-- permissão de organizador, o criador continua gerindo o que criou.
create function private.evento_travar_gestor(p_id uuid) returns public.evento
language plpgsql security definer set search_path = '' as $$
declare v public.evento;
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into v from public.evento e where e.id = p_id for update;
  if not found or v.expira_em <= now() then raise exception 'evento_nao_encontrado'; end if;
  if not (v.criado_por = auth.uid() or private.eh_admin()) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return v;
end;
$$;

-- Capa = imagem do post do evento (mesmo balde e mesma regra de caminho dos posts: <quem enviou>/<post>/<0..3>.(webp|jpg)).
create function private.evento_gravar_capa(p_post uuid, p_capa jsonb, p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_path text; v_larg integer; v_alt integer; v_txt text;
begin
  if p_capa is null or jsonb_typeof(p_capa) <> 'object' then raise exception 'capa_invalida'; end if;
  v_path := p_capa ->> 'path';
  if v_path is null or v_path !~ ('^' || p_uid::text || '/' || p_post::text || '/[0-3]\.(webp|jpg)$') then raise exception 'capa_invalida'; end if;
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'posts' and o.name = v_path and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 5242880
  ) then raise exception 'capa_invalida'; end if;
  if (p_capa ->> 'largura') !~ '^\d{1,4}$' or (p_capa ->> 'altura') !~ '^\d{1,4}$' then raise exception 'capa_invalida'; end if;
  v_larg := (p_capa ->> 'largura')::integer;
  v_alt := (p_capa ->> 'altura')::integer;
  if v_larg not between 1 and 1600 or v_alt not between 1 and 1600 then raise exception 'capa_invalida'; end if;
  v_txt := nullif(btrim(coalesce(p_capa ->> 'alt', '')), '');
  if v_txt is not null and (char_length(v_txt) > 200 or v_txt ~ '[\x01-\x08\x0b-\x1f\x7f]') then raise exception 'capa_invalida'; end if;
  insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura, texto_alt)
  values (p_post, 0, v_path, v_larg, v_alt, v_txt)
  on conflict (post_id, posicao) do update
    set arquivo_path = excluded.arquivo_path, largura = excluded.largura, altura = excluded.altura, texto_alt = excluded.texto_alt;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura
-- ---------------------------------------------------------------------------
create function public.evento_sou_organizador() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return auth.uid() is not null and private.evento_pode_criar();
end;
$$;

-- aba: 'proximos' (ativos que ainda não terminaram, do mais próximo) ou 'passados' (terminados e cancelados dentro da guarda).
create function public.evento_listar(p_aba text default 'proximos')
returns table (
  id uuid, titulo text, inicio timestamptz, fim timestamptz, termina_em timestamptz, dia_inteiro boolean, "local" text, estado text,
  capa_path text, post_id uuid, vespera boolean, no_dia boolean, instante_vespera timestamptz, instante_no_dia timestamptz,
  descricao_trecho text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.evento_exigir_membro();
  if p_aba not in ('proximos', 'passados') then raise exception 'aba_invalida'; end if;
  return query
  select e.id, e.titulo, e.inicio, e.fim, e.termina_em, e.dia_inteiro, e."local", e.estado,
         (select i.arquivo_path from public.post p join public.post_imagem i on i.post_id = p.id and i.posicao = 0 where p.evento_id = e.id),
         (select p.id from public.post p where p.evento_id = e.id),
         coalesce(l.na_vespera, false), coalesce(l.no_dia, false),
         private.evento_instante(e.inicio, e.dia_inteiro, 'vespera'), private.evento_instante(e.inicio, e.dia_inteiro, 'no_dia'),
         left(e.descricao, 200)
    from public.evento e
    left join public.evento_lembrete l on l.evento_id = e.id and l.perfil_id = auth.uid()
   where e.expira_em > now()
     and case p_aba
           when 'proximos' then e.estado = 'ativo' and e.termina_em > now()
           else e.estado = 'cancelado' or e.termina_em <= now()
         end
   order by case when p_aba = 'proximos' then e.inicio end asc, case when p_aba = 'passados' then e.inicio end desc, e.id
   limit 100;
end;
$$;

create function public.evento_obter(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.evento; v_post uuid; v_capa jsonb; v_cri jsonb; v_meu jsonb;
begin
  perform private.evento_exigir_membro();
  select * into v from public.evento e where e.id = p_id and e.expira_em > now();
  if not found then raise exception 'evento_nao_encontrado'; end if;
  select p.id into v_post from public.post p where p.evento_id = v.id;
  select jsonb_build_object('path', i.arquivo_path, 'largura', i.largura, 'altura', i.altura, 'alt', i.texto_alt)
    into v_capa from public.post_imagem i where i.post_id = v_post and i.posicao = 0;
  select jsonb_build_object('id', a.id, 'usuario', a.usuario, 'nome', a.nome) into v_cri from public.perfil a where a.id = v.criado_por;
  select jsonb_build_object('vespera', l.na_vespera, 'no_dia', l.no_dia) into v_meu
    from public.evento_lembrete l where l.evento_id = v.id and l.perfil_id = auth.uid();
  return jsonb_build_object(
    'id', v.id, 'titulo', v.titulo, 'descricao', v.descricao, 'inicio', v.inicio, 'fim', v.fim, 'dia_inteiro', v.dia_inteiro,
    'termina_em', v.termina_em, 'local', v."local", 'link', v.link, 'estado', v.estado, 'cancelado_em', v.cancelado_em,
    'total_lembretes', v.total_lembretes, 'post_id', v_post, 'capa', v_capa, 'criado_por', v_cri, 'meu_lembrete', v_meu,
    'pode_gerir', (v.criado_por = auth.uid() or private.eh_admin()), 'expira_em', v.expira_em,
    'instante_vespera', private.evento_instante(v.inicio, v.dia_inteiro, 'vespera'),
    'instante_no_dia', private.evento_instante(v.inicio, v.dia_inteiro, 'no_dia')
  );
end;
$$;

-- Os lembretes da própria pessoa (coluna lateral "Meus lembretes").
create function public.evento_meus_lembretes()
returns table (evento_id uuid, titulo text, inicio timestamptz, dia_inteiro boolean, vespera boolean, no_dia boolean,
               instante_vespera timestamptz, instante_no_dia timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.evento_exigir_membro();
  return query
  select e.id, e.titulo, e.inicio, e.dia_inteiro, l.na_vespera, l.no_dia,
         private.evento_instante(e.inicio, e.dia_inteiro, 'vespera'), private.evento_instante(e.inicio, e.dia_inteiro, 'no_dia')
    from public.evento_lembrete l join public.evento e on e.id = l.evento_id
   where l.perfil_id = auth.uid() and e.estado = 'ativo' and e.termina_em > now()
   order by e.inicio, e.id
   limit 20;
end;
$$;

-- ---------------------------------------------------------------------------
-- Escrita do organizador
-- ---------------------------------------------------------------------------
create function public.evento_criar(
  p_post uuid, p_titulo text, p_descricao text, p_inicio timestamptz, p_fim timestamptz,
  p_dia_inteiro boolean, p_local text, p_link text, p_capa jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record; d record; v_id uuid;
begin
  perform private.evento_exigir_organizador();
  if p_post is null then raise exception 'evento_invalido'; end if;
  if not private.consumir_limite('evento_criar', 20, 3600) then raise exception 'limite_acoes'; end if;
  -- Serializa por organizador para o teto diário não ser furado por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('evento:' || v_uid::text, 0));
  if (select count(*) from public.evento where criado_por = v_uid and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'limite_eventos';
  end if;
  select * into c from private.evento_campos(p_titulo, p_descricao, p_local, p_link);
  select * into d from private.evento_normalizar(p_inicio, p_fim, p_dia_inteiro);
  if d.o_termina <= now() then raise exception 'datas_invalidas'; end if;

  insert into public.evento (titulo, descricao, inicio, fim, dia_inteiro, termina_em, "local", link, criado_por, no_feed_ate, expira_em)
  values (c.o_titulo, c.o_descricao, d.o_inicio, d.o_fim, p_dia_inteiro, d.o_termina, c.o_local, c.o_link, v_uid, d.o_termina, d.o_termina)
  returning id into v_id;

  begin
    insert into public.post (id, autor_id, texto, evento_id)
    values (p_post, v_uid, private.evento_texto_post(c.o_titulo, d.o_inicio, p_dia_inteiro, c.o_local, 'ativo'), v_id);
  exception when unique_violation then
    raise exception 'evento_invalido';
  end;
  if p_capa is not null then perform private.evento_gravar_capa(p_post, p_capa, v_uid); end if;

  perform private.registrar_auditoria(v_uid, 'evento_criado', 'evento', v_id::text, null,
                                      jsonb_build_object('titulo', c.o_titulo, 'inicio', d.o_inicio));
  return jsonb_build_object('id', v_id, 'post_id', p_post);
end;
$$;

create function public.evento_editar(
  p_id uuid, p_titulo text, p_descricao text, p_inicio timestamptz, p_fim timestamptz,
  p_dia_inteiro boolean, p_local text, p_link text, p_capa jsonb default null, p_remover_capa boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.evento; c record; d record; v_post uuid; v_mudou text[] := '{}'; v_relevante boolean;
begin
  v := private.evento_travar_gestor(p_id);
  if v.estado <> 'ativo' then raise exception 'evento_cancelado'; end if;
  if v.termina_em <= now() then raise exception 'evento_encerrado'; end if;
  if not private.consumir_limite('evento_editar', 60, 3600) then raise exception 'limite_acoes'; end if;
  select * into c from private.evento_campos(p_titulo, p_descricao, p_local, p_link);
  select * into d from private.evento_normalizar(p_inicio, p_fim, p_dia_inteiro);
  if d.o_termina <= now() then raise exception 'datas_invalidas'; end if;

  if c.o_titulo <> v.titulo then v_mudou := array_append(v_mudou, 'titulo'); end if;
  if c.o_descricao <> v.descricao then v_mudou := array_append(v_mudou, 'descricao'); end if;
  if d.o_inicio <> v.inicio or d.o_fim is distinct from v.fim or p_dia_inteiro <> v.dia_inteiro then v_mudou := array_append(v_mudou, 'data'); end if;
  if c.o_local <> v."local" then v_mudou := array_append(v_mudou, 'local'); end if;
  if c.o_link is distinct from v.link then v_mudou := array_append(v_mudou, 'link'); end if;
  -- Só data/hora, local e link avisam quem marcou lembrete; título, descrição e capa não.
  v_relevante := v_mudou && array['data', 'local', 'link'];

  update public.evento
     set titulo = c.o_titulo, descricao = c.o_descricao, inicio = d.o_inicio, fim = d.o_fim, dia_inteiro = p_dia_inteiro,
         termina_em = d.o_termina, "local" = c.o_local, link = c.o_link, atualizado_em = now(),
         mudanca_em = case when v_relevante then now() else mudanca_em end
   where id = p_id;

  select p.id into v_post from public.post p where p.evento_id = p_id;
  if v_post is not null then
    perform set_config('estagram.evento_interno', 'on', true);
    update public.post set texto = private.evento_texto_post(c.o_titulo, d.o_inicio, p_dia_inteiro, c.o_local, 'ativo') where id = v_post;
    if p_remover_capa then
      delete from public.post_imagem where post_id = v_post and posicao = 0;
      v_mudou := array_append(v_mudou, 'capa');
    elsif p_capa is not null then
      perform private.evento_gravar_capa(v_post, p_capa, auth.uid());
      v_mudou := array_append(v_mudou, 'capa');
    end if;
  end if;

  perform private.registrar_auditoria(auth.uid(), 'evento_editado', 'evento', p_id::text, null,
                                      jsonb_build_object('campos', to_jsonb(v_mudou), 'por_criador', v.criado_por = auth.uid()));
end;
$$;

-- Cancelar mantém o evento visível por 7 dias como "Cancelado" e avisa só quem tem lembrete. O admin precisa de motivo
-- quando cancela evento de outra pessoa (vai só para a auditoria).
create function public.evento_cancelar(p_id uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.evento; v_mot text; v_post uuid;
begin
  v := private.evento_travar_gestor(p_id);
  if v.estado <> 'ativo' then raise exception 'evento_cancelado'; end if;
  if v.termina_em <= now() then raise exception 'evento_encerrado'; end if;
  if not private.consumir_limite('evento_cancelar', 30, 3600) then raise exception 'limite_acoes'; end if;
  if v.criado_por is distinct from auth.uid() then v_mot := private.motivo_ok(p_motivo);
  elsif nullif(btrim(coalesce(p_motivo, '')), '') is not null then v_mot := private.motivo_ok(p_motivo);
  end if;

  update public.evento
     set estado = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid(), atualizado_em = now(), mudanca_em = null
   where id = p_id;
  select p.id into v_post from public.post p where p.evento_id = p_id;
  if v_post is not null then
    perform set_config('estagram.evento_interno', 'on', true);
    update public.post set texto = private.evento_texto_post(v.titulo, v.inicio, v.dia_inteiro, v."local", 'cancelado') where id = v_post;
  end if;
  insert into public.notificacao (destinatario_id, tipo, texto, evento_id)
  select l.perfil_id, 'evento', left('O evento «' || v.titulo || '» foi cancelado.', 300), p_id
    from public.evento_lembrete l join public.perfil pf on pf.id = l.perfil_id and pf.status = 'ativo'
   where l.evento_id = p_id;
  perform private.registrar_auditoria(auth.uid(), 'evento_cancelado', 'evento', p_id::text, v_mot,
                                      jsonb_build_object('titulo', v.titulo, 'por_criador', v.criado_por = auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------------
-- Escrita do admin
-- ---------------------------------------------------------------------------
-- Remove de verdade (evento, capa, post com curtidas e comentários, lembretes e avisos). Só admin, com motivo.
create function public.evento_remover(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.evento; v_mot text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  if not private.consumir_limite('evento_remover', 30, 3600) then raise exception 'limite_acoes'; end if;
  select * into v from public.evento e where e.id = p_id for update;
  if not found then raise exception 'evento_nao_encontrado'; end if;
  delete from public.evento where id = p_id;
  if v.criado_por is not null and v.criado_por <> auth.uid() then
    insert into public.notificacao (destinatario_id, tipo, texto)
    values (v.criado_por, 'moderacao', left('Um evento seu foi removido pela administração. Motivo: ' || v_mot, 300));
  end if;
  perform private.registrar_auditoria(auth.uid(), 'evento_removido', 'evento', p_id::text, v_mot,
                                      jsonb_build_object('titulo', v.titulo, 'criado_por', v.criado_por));
end;
$$;

-- Moderação de post: o post de um evento não é removido sozinho; remove-se o evento inteiro (o card some do feed junto).
create or replace function private.moderar_remover_post(p_post uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_autor uuid; v_evento uuid; v_titulo text;
begin
  select p.evento_id into v_evento from public.post p where p.id = p_post and p.removido_em is null;
  if v_evento is not null then
    select e.criado_por, e.titulo into v_autor, v_titulo from public.evento e where e.id = v_evento;
    delete from public.evento where id = v_evento;
    if v_autor is not null then
      insert into public.notificacao (destinatario_id, tipo, texto)
      values (v_autor, 'moderacao', left('Um evento seu foi removido pela administração. Motivo: ' || p_motivo, 300));
    end if;
    perform private.registrar_auditoria(p_admin, 'evento_removido', 'evento', v_evento::text, p_motivo,
                                        jsonb_build_object('titulo', v_titulo, 'criado_por', v_autor, 'via', 'denuncia'));
    return true;
  end if;
  update public.post set removido_em = now(), removido_por = p_admin
   where id = p_post and removido_em is null returning autor_id into v_autor;
  if not found then return false; end if;
  insert into public.notificacao (destinatario_id, tipo, texto)
  values (v_autor, 'moderacao', left('Um post seu foi removido pela administração. Motivo: ' || p_motivo, 300));
  perform private.registrar_auditoria(p_admin, 'post_removido_admin', 'post', p_post::text, p_motivo,
                                      jsonb_build_object('autor', v_autor));
  return true;
end;
$$;

create function public.evento_conceder_organizador(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil;
begin
  perform private.exigir_admin();
  select * into v from public.perfil p where p.id = p_perfil;
  if not found or v.status <> 'ativo' or v.papel <> 'membro' then raise exception 'acao_nao_permitida'; end if;
  insert into public.evento_organizador (perfil_id, concedido_por) values (p_perfil, auth.uid()) on conflict do nothing;
  if found then
    perform private.registrar_auditoria(auth.uid(), 'evento_organizador_concedido', 'perfil', p_perfil::text);
  end if;
end;
$$;

create function public.evento_revogar_organizador(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  delete from public.evento_organizador where perfil_id = p_perfil;
  if found then
    perform private.registrar_auditoria(auth.uid(), 'evento_organizador_revogado', 'perfil', p_perfil::text);
  end if;
end;
$$;

create function public.evento_listar_organizadores() returns table (perfil_id uuid, usuario text, nome text, concedido_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.exigir_admin();
  return query
  select o.perfil_id, p.usuario, p.nome, o.concedido_em
    from public.evento_organizador o join public.perfil p on p.id = o.perfil_id
   order by p.nome, o.perfil_id
   limit 200;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lembretes (a pessoa escolhe, por evento, ao tocar em "Lembrar-me")
-- ---------------------------------------------------------------------------
-- Opções cujo horário já passou não podem ser ligadas (uma já ligada pode ficar). As duas desligadas apagam o lembrete.
create function public.evento_lembrar(p_evento uuid, p_vespera boolean, p_no_dia boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v public.evento; l public.evento_lembrete; v_total integer;
begin
  perform private.evento_exigir_membro();
  if p_vespera is null or p_no_dia is null then raise exception 'lembrete_invalido'; end if;
  if not private.consumir_limite('evento_lembrar', 60, 3600) then raise exception 'limite_acoes'; end if;
  select * into v from public.evento e where e.id = p_evento and e.expira_em > now() for share;
  if not found then raise exception 'evento_nao_encontrado'; end if;
  if v.estado <> 'ativo' then raise exception 'evento_cancelado'; end if;
  if v.termina_em <= now() then raise exception 'evento_encerrado'; end if;
  select * into l from public.evento_lembrete x where x.evento_id = p_evento and x.perfil_id = v_uid;

  if p_vespera and not coalesce(l.na_vespera, false) and private.evento_instante(v.inicio, v.dia_inteiro, 'vespera') <= now() then
    raise exception 'lembrete_passado';
  end if;
  if p_no_dia and not coalesce(l.no_dia, false) and private.evento_instante(v.inicio, v.dia_inteiro, 'no_dia') <= now() then
    raise exception 'lembrete_passado';
  end if;

  if not p_vespera and not p_no_dia then
    delete from public.evento_lembrete where evento_id = p_evento and perfil_id = v_uid;
  else
    if l.evento_id is null and (select count(*) from public.evento_lembrete x join public.evento e on e.id = x.evento_id
                                 where x.perfil_id = v_uid and e.termina_em > now()) >= 200 then
      raise exception 'limite_lembretes';
    end if;
    insert into public.evento_lembrete (evento_id, perfil_id, na_vespera, no_dia)
    values (p_evento, v_uid, p_vespera, p_no_dia)
    on conflict (evento_id, perfil_id) do update set na_vespera = excluded.na_vespera, no_dia = excluded.no_dia;
  end if;
  select e.total_lembretes into v_total from public.evento e where e.id = p_evento;
  return jsonb_build_object('vespera', p_vespera, 'no_dia', p_no_dia, 'total', v_total);
end;
$$;

-- ---------------------------------------------------------------------------
-- Disparo (pg_cron a cada 5 minutos) e limpeza (diária)
-- ---------------------------------------------------------------------------
-- 1) Lembretes no horário (idempotente: evento_aviso impede repetir; não manda lembrete atrasado mais de 2 horas).
-- 2) Aviso de mudança de data/hora/local/link, no máximo um por evento a cada 30 minutos (mudanças seguidas viram um aviso só).
create function private.evento_disparar_avisos(p_agora timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_a integer := 0; v_b integer := 0;
begin
  with candidatos as (
    select e.id as evento_id, l.perfil_id, t.tipo, t.instante, e.titulo, e.inicio, e.dia_inteiro, e."local"
      from public.evento e
      join public.evento_lembrete l on l.evento_id = e.id
      join public.perfil pf on pf.id = l.perfil_id and pf.status = 'ativo'
      cross join lateral (values
        ('vespera'::text, private.evento_instante(e.inicio, e.dia_inteiro, 'vespera'), l.na_vespera),
        ('no_dia'::text, private.evento_instante(e.inicio, e.dia_inteiro, 'no_dia'), l.no_dia)
      ) as t(tipo, instante, ativo)
     where e.estado = 'ativo' and e.termina_em > p_agora and t.ativo
       and t.instante <= p_agora and t.instante > p_agora - interval '2 hours'
  ), novos as (
    insert into public.evento_aviso (evento_id, perfil_id, tipo, instante)
    select c.evento_id, c.perfil_id, c.tipo, c.instante from candidatos c
    on conflict do nothing
    returning evento_id, perfil_id, tipo, instante
  ), enviados as (
    insert into public.notificacao (destinatario_id, tipo, texto, evento_id)
    select n.perfil_id, 'evento',
           left(case when n.tipo = 'vespera' then 'Amanhã' else 'Hoje' end ||
                case when c.dia_inteiro then '' else ' às ' || to_char(c.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') end ||
                ': «' || c.titulo || '» · ' || c."local", 300),
           n.evento_id
      from novos n
      join candidatos c on c.evento_id = n.evento_id and c.perfil_id = n.perfil_id and c.tipo = n.tipo and c.instante = n.instante
    returning 1
  )
  select count(*) into v_a from enviados;

  with alvo as (
    update public.evento e
       set aviso_mudanca_em = p_agora, mudanca_em = null
     where e.mudanca_em is not null
       and (e.aviso_mudanca_em is null or e.aviso_mudanca_em <= p_agora - interval '30 minutes')
    returning e.id, e.titulo, e.inicio, e.dia_inteiro, e."local", e.estado, e.termina_em
  ), enviados as (
    insert into public.notificacao (destinatario_id, tipo, texto, evento_id)
    select l.perfil_id, 'evento',
           left('O evento «' || a.titulo || '» mudou: ' ||
                case when a.dia_inteiro then to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
                     else to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI') end ||
                ' · ' || a."local", 300),
           a.id
      from alvo a
      join public.evento_lembrete l on l.evento_id = a.id
      join public.perfil pf on pf.id = l.perfil_id and pf.status = 'ativo'
     where a.estado = 'ativo' and a.termina_em > p_agora
    returning 1
  )
  select count(*) into v_b from enviados;
  return v_a + v_b;
end;
$$;

-- Apaga de verdade o que venceu (evento, post com curtidas/comentários/imagens, lembretes, avisos do sino).
-- Os arquivos de capa ficam órfãos e saem pela limpeza de órfãos dos posts.
create function private.evento_limpar() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  delete from public.evento where expira_em <= now();
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Anonimizar um membro apaga os lembretes e a permissão de organizador dele (os eventos que criou continuam).
create function private.evento_limpar_dados_membro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.evento_lembrete where perfil_id = new.id;
  delete from public.evento_organizador where perfil_id = new.id;
  return null;
end;
$$;
create trigger perfil_evento_anonimizado after update of anonimizado_em on public.perfil
  for each row when (old.anonimizado_em is null and new.anonimizado_em is not null)
  execute function private.evento_limpar_dados_membro();

select cron.schedule('eventos-avisos', '*/5 * * * *', 'select private.evento_disparar_avisos()');
select cron.schedule('eventos-limpar', '37 6 * * *', 'select private.evento_limpar()');

-- ---------------------------------------------------------------------------
-- Feed: o post do evento aparece só no Geral (e no detalhe), enquanto o evento não terminou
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
  imagens jsonb, eh_meu boolean, curtidas integer, comentarios integer, eu_curti boolean, evento jsonb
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
         exists (select 1 from public.curtida c where c.post_id = p.id and c.perfil_id = (select auth.uid())),
         case when ev.id is null then null else jsonb_build_object(
           'id', ev.id, 'titulo', ev.titulo, 'inicio', ev.inicio, 'fim', ev.fim, 'termina_em', ev.termina_em, 'dia_inteiro', ev.dia_inteiro,
           'local', ev."local", 'estado', ev.estado, 'trecho', left(ev.descricao, 200),
           'instante_vespera', private.evento_instante(ev.inicio, ev.dia_inteiro, 'vespera'),
           'instante_no_dia', private.evento_instante(ev.inicio, ev.dia_inteiro, 'no_dia'),
           'meu_lembrete', (select jsonb_build_object('vespera', l.na_vespera, 'no_dia', l.no_dia)
                              from public.evento_lembrete l
                             where l.evento_id = ev.id and l.perfil_id = (select auth.uid()))) end
    from public.post p
    join public.perfil a on a.id = p.autor_id
    left join public.evento ev on ev.id = p.evento_id
   where p.removido_em is null
     and (p.evento_id is null
          or (ev.id is not null and case p_aba
                when 'geral' then ev.no_feed_ate > now()
                when 'detalhe' then true
                else false end))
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

-- Contagem de "posts novos": o post de evento só conta no Geral e enquanto está no feed.
create or replace function public.posts_novos(p_aba text, p_desde timestamptz)
returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from (
    select 1
      from public.post p
      left join public.evento ev on ev.id = p.evento_id
     where p.removido_em is null
       and p.criado_em > p_desde
       and p.autor_id <> (select auth.uid())
       and (p.evento_id is null or (p_aba = 'geral' and ev.no_feed_ate > now()))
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
-- Sino: a listagem devolve o id do evento (coluna nova no fim; o app Android ignora chaves novas)
-- ---------------------------------------------------------------------------
drop function public.listar_notificacoes(timestamptz, uuid, integer);
create function public.listar_notificacoes(
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, tipo public.tipo_notificacao, qtd integer, criado_em timestamptz, lida boolean,
  ator_usuario text, ator_nome text, post_id uuid, post_trecho text, comentario_trecho text, texto text, agenda_id uuid,
  evento_id uuid
)
language sql stable security invoker set search_path = '' as $$
  select n.id, n.tipo, n.qtd, n.criado_em, n.lida_em is not null,
         a.usuario, a.nome, n.post_id, left(p.texto, 80), left(c.texto, 100), n.texto, n.agenda_id, n.evento_id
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
-- Push: preferência "Lembretes de eventos" (padrão ligada) e envio do aviso de evento
-- ---------------------------------------------------------------------------
alter table public.push_preferencia add column evento boolean not null default true;

create or replace function public.push_estado(p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); r public.push_preferencia;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into r from public.push_preferencia where perfil_id = v_uid;
  return jsonb_build_object(
    'neste_aparelho', p_endpoint is not null and exists (select 1 from public.push_assinatura where endpoint = p_endpoint and perfil_id = v_uid),
    'aparelhos', (select count(*) from public.push_assinatura where perfil_id = v_uid),
    'seguidor', coalesce(r.seguidor, true), 'curtida', coalesce(r.curtida, true),
    'comentario', coalesce(r.comentario, true), 'instant', coalesce(r.instant, true), 'mencao', coalesce(r.mencao, true),
    'mensagem', coalesce(r.mensagem, true), 'evento', coalesce(r.evento, true));
end;
$$;

-- As versões de 5 e 6 parâmetros continuam existindo (web e app antigos durante a publicação); não mexem em `evento`.
create function public.push_definir_preferencias(
  p_seguidor boolean, p_curtida boolean, p_comentario boolean, p_instant boolean, p_mencao boolean, p_mensagem boolean, p_evento boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_seguidor is null or p_curtida is null or p_comentario is null or p_instant is null or p_mencao is null
     or p_mensagem is null or p_evento is null then
    raise exception 'preferencia_invalida';
  end if;
  if not private.consumir_limite('push_preferencias', 30) then raise exception 'limite_acoes'; end if;
  insert into public.push_preferencia (perfil_id, seguidor, curtida, comentario, instant, mencao, mensagem, evento)
  values (auth.uid(), p_seguidor, p_curtida, p_comentario, p_instant, p_mencao, p_mensagem, p_evento)
  on conflict (perfil_id) do update
    set seguidor = excluded.seguidor, curtida = excluded.curtida, comentario = excluded.comentario, instant = excluded.instant,
        mencao = excluded.mencao, mensagem = excluded.mensagem, evento = excluded.evento;
end;
$$;

-- Igual à versão anterior (troca de senha) mais o tipo 'evento': sem autor, texto montado pelo banco, preferência própria.
create or replace function public.push_preparar(p_notificacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  nt public.notificacao;
  v_nome text; v_usuario text; v_corpo text; v_url text; v_tag text;
  v_quer boolean; v_subs jsonb; v_android jsonb; v_cont integer;
begin
  select * into nt from public.notificacao where id = p_notificacao;
  if not found or nt.lida_em is not null or nt.criado_em < now() - interval '10 minutes'
     or (nt.ator_id is null and nt.tipo <> 'evento') then
    return null;
  end if;
  if not exists (select 1 from public.perfil p where p.id = nt.destinatario_id and p.status = 'ativo') then return null; end if;
  if nt.tipo <> 'evento' then
    select left(regexp_replace(p.nome, '[[:cntrl:]]', '', 'g'), 60), p.usuario into v_nome, v_usuario
      from public.perfil p where p.id = nt.ator_id and p.status = 'ativo';
    if v_nome is null then return null; end if;
  elsif nt.evento_id is null or nt.texto is null then
    return null;
  end if;

  select case nt.tipo
           when 'seguidor' then coalesce(pp.seguidor, true)
           when 'curtida' then coalesce(pp.curtida, true)
           when 'comentario' then coalesce(pp.comentario, true)
           when 'instant' then coalesce(pp.instant, true)
           when 'reacao_instant' then coalesce(pp.instant, true)
           when 'mencao' then coalesce(pp.mencao, true)
           when 'evento' then coalesce(pp.evento, true)
           when 'moderacao' then exists (select 1 from public.perfil d where d.id = nt.destinatario_id and d.papel = 'admin')
           else false end
    into v_quer
    from (select 1) x left join public.push_preferencia pp on pp.perfil_id = nt.destinatario_id;
  if not v_quer then return null; end if;

  case nt.tipo
    when 'seguidor' then v_corpo := v_nome || ' começou a seguir você'; v_url := '/u/' || v_usuario; v_tag := 'seguidor:' || nt.ator_id;
    when 'curtida' then v_corpo := v_nome || ' curtiu o seu post'; v_url := '/post/' || nt.post_id; v_tag := 'curtida:' || nt.post_id;
    when 'comentario' then v_corpo := v_nome || ' comentou no seu post'; v_url := '/post/' || nt.post_id; v_tag := 'comentario:' || nt.post_id;
    when 'mencao' then v_corpo := v_nome || ' marcou você em um post'; v_url := '/post/' || nt.post_id; v_tag := 'mencao:' || nt.post_id;
    when 'moderacao' then v_corpo := v_nome || ' pediu a liberação da troca de senha'; v_url := '/admin/membros?q=' || v_usuario; v_tag := 'senha:' || nt.ator_id;
    when 'evento' then
      v_corpo := left(regexp_replace(nt.texto, '[[:cntrl:]]', ' ', 'g'), 140);
      v_url := '/eventos/' || nt.evento_id; v_tag := 'evento:' || nt.evento_id;
    when 'instant' then v_corpo := v_nome || ' enviou um Instant'; v_url := '/instants'; v_tag := 'instant:' || nt.ator_id;
    else v_corpo := v_nome || ' reagiu ao seu Instant'; v_url := '/instants'; v_tag := 'reacao:' || nt.ator_id;
  end case;
  if (nt.tipo in ('curtida', 'comentario', 'mencao') and nt.post_id is null) then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_subs from public.push_assinatura s where s.perfil_id = nt.destinatario_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'token', a.token)), '[]'::jsonb)
    into v_android from public.push_aparelho a where a.perfil_id = nt.destinatario_id;
  if v_subs = '[]'::jsonb and v_android = '[]'::jsonb then return null; end if;

  -- Teto de 30 pushes por hora por pessoa (a notificação dentro do app continua existindo).
  insert into private.limite_uso as l (perfil_id, acao, janela, n)
  values (nt.destinatario_id, 'push_envio', date_trunc('hour', now()), 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning l.n into v_cont;
  if v_cont > 30 then return null; end if;

  return jsonb_build_object('corpo', v_corpo, 'url', v_url, 'tag', v_tag, 'assinaturas', v_subs, 'android', v_android);
end;
$$;

create or replace function private.notificacao_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if new.tipo not in ('seguidor', 'curtida', 'comentario', 'instant', 'reacao_instant', 'mencao', 'moderacao', 'evento') then return new; end if;
  -- 'moderacao' só chega aqui com autor (pedido de troca de senha para o admin); push_preparar confere de novo.
  if new.tipo = 'moderacao' and new.ator_id is null then return new; end if;
  if not exists (select 1 from public.push_assinatura where perfil_id = new.destinatario_id)
     and not exists (select 1 from public.push_aparelho where perfil_id = new.destinatario_id) then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_enviar_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token';
  if v_url is null or v_token is null then return new; end if;
  perform net.http_post(url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token),
    body := jsonb_build_object('notificacao', new.id), timeout_milliseconds := 10000);
  return new;
exception when others then
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------------
revoke all on function
  private.evento_prazos(), private.evento_lembrete_contar(), private.post_evento_protegido(),
  private.evento_normalizar(timestamptz, timestamptz, boolean),
  private.evento_campos(text, text, text, text), private.evento_texto_post(text, timestamptz, boolean, text, text),
  private.evento_pode_criar(), private.evento_exigir_organizador(), private.evento_exigir_membro(),
  private.evento_travar_gestor(uuid), private.evento_gravar_capa(uuid, jsonb, uuid),
  private.evento_disparar_avisos(timestamptz), private.evento_limpar(), private.evento_limpar_dados_membro()
  from public, anon, authenticated;
-- A política de leitura do evento chama private.membro_ativo(), que já é liberada ao authenticated. O feed (security invoker)
-- calcula os horários dos lembretes com esta função pura de horário, que não lê tabela nenhuma.
revoke all on function private.evento_instante(timestamptz, boolean, text) from public, anon;
grant execute on function private.evento_instante(timestamptz, boolean, text) to authenticated;

revoke all on function
  public.evento_sou_organizador(), public.evento_listar(text), public.evento_obter(uuid), public.evento_meus_lembretes(),
  public.evento_criar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb),
  public.evento_editar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, boolean),
  public.evento_cancelar(uuid, text), public.evento_remover(uuid, text), public.evento_lembrar(uuid, boolean, boolean),
  public.evento_conceder_organizador(uuid), public.evento_revogar_organizador(uuid), public.evento_listar_organizadores(),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz),
  public.listar_notificacoes(timestamptz, uuid, integer),
  public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean, boolean, boolean)
  from public, anon;
grant execute on function
  public.evento_sou_organizador(), public.evento_listar(text), public.evento_obter(uuid), public.evento_meus_lembretes(),
  public.evento_criar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb),
  public.evento_editar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, boolean),
  public.evento_cancelar(uuid, text), public.evento_remover(uuid, text), public.evento_lembrar(uuid, boolean, boolean),
  public.evento_conceder_organizador(uuid), public.evento_revogar_organizador(uuid), public.evento_listar_organizadores(),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz),
  public.listar_notificacoes(timestamptz, uuid, integer),
  public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean, boolean, boolean)
  to authenticated;
