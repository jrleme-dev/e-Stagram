-- Ticket 48a: mensagens diretas 1:1 (só texto) entre seguidores mútuos, com bloqueio de pessoas.
-- Todas as tabelas: RLS ligada, sem política e sem privilégio; acesso só por funções security definer.
-- Limites no banco: 30 mensagens/min, 20 conversas novas/dia, 200 conversas por pessoa, 1.000 caracteres.
-- O admin NÃO lê conversas: só o recorte de uma mensagem denunciada (20 mensagens, 30 dias).

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.bloqueio (
  quem uuid not null references public.perfil (id) on delete cascade,
  bloqueado uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (quem, bloqueado),
  check (quem <> bloqueado)
);
alter table public.bloqueio enable row level security;
revoke all on public.bloqueio from public, anon, authenticated;
create index bloqueio_bloqueado_idx on public.bloqueio (bloqueado, quem);

-- Se uma das pessoas apagar a conta, a conversa continua para a outra (par fica nulo, mensagens sem autor).
create table public.conversa (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'direta' check (tipo in ('direta', 'grupo')),
  par_menor uuid references public.perfil (id) on delete set null,
  par_maior uuid references public.perfil (id) on delete set null,
  ultima_mensagem_em timestamptz,
  criada_em timestamptz not null default now(),
  criada_por uuid references public.perfil (id) on delete set null,
  check (tipo = 'grupo' or par_menor < par_maior)
);
alter table public.conversa enable row level security;
revoke all on public.conversa from public, anon, authenticated;
create unique index conversa_par_idx on public.conversa (par_menor, par_maior) where tipo = 'direta';
create index conversa_ultima_idx on public.conversa (ultima_mensagem_em desc, id desc);
create index conversa_criada_por_idx on public.conversa (criada_por, criada_em desc);

create table public.conversa_participante (
  conversa_id uuid not null references public.conversa (id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  lido_ate bigint not null default 0,
  nao_lidas integer not null default 0 check (nao_lidas >= 0),
  silenciada boolean not null default false,
  -- "Apagar conversa só para mim": mensagens com id até este valor não aparecem para esta pessoa.
  oculta_ate bigint not null default 0,
  pode_enviar boolean not null default true,
  administrador boolean not null default false,
  entrou_em timestamptz not null default now(),
  saiu_em timestamptz,
  primary key (conversa_id, perfil_id)
);
alter table public.conversa_participante enable row level security;
revoke all on public.conversa_participante from public, anon, authenticated;
create index conversa_participante_perfil_idx on public.conversa_participante (perfil_id, conversa_id);

create table public.mensagem (
  id bigint generated always as identity primary key,
  -- Gerado na tela: repetir o envio (rede ruim, toque duplo) não duplica.
  id_cliente uuid not null,
  conversa_id uuid not null references public.conversa (id) on delete cascade,
  autor_id uuid references public.perfil (id) on delete set null,
  texto text,
  resposta_a bigint references public.mensagem (id) on delete set null,
  criada_em timestamptz not null default now(),
  editada_em timestamptz,
  removida_em timestamptz,
  atualizada_em timestamptz not null default now(),
  check ((removida_em is null and texto is not null and char_length(texto) between 1 and 1000)
         or (removida_em is not null and texto is null))
);
alter table public.mensagem enable row level security;
revoke all on public.mensagem from public, anon, authenticated;
create unique index mensagem_cliente_idx on public.mensagem (autor_id, id_cliente);
create index mensagem_conversa_idx on public.mensagem (conversa_id, id desc);
create index mensagem_atualizada_idx on public.mensagem (conversa_id, atualizada_em);

create table public.mensagem_preferencia (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  confirmar_leitura boolean not null default true
);
alter table public.mensagem_preferencia enable row level security;
revoke all on public.mensagem_preferencia from public, anon, authenticated;

-- Recorte da conversa guardado quando uma mensagem é denunciada (30 dias). A leitura pelo admin vem no ticket 48e.
create table public.mensagem_recorte (
  id uuid primary key default gen_random_uuid(),
  mensagem_id bigint not null,
  denunciante_id uuid references public.perfil (id) on delete set null,
  alvo_perfil_id uuid not null references public.perfil (id) on delete cascade,
  mensagens jsonb not null,
  criado_em timestamptz not null default now(),
  retido_ate timestamptz not null
);
alter table public.mensagem_recorte enable row level security;
revoke all on public.mensagem_recorte from public, anon, authenticated;
create index mensagem_recorte_retido_idx on public.mensagem_recorte (retido_ate);
create index mensagem_recorte_msg_idx on public.mensagem_recorte (mensagem_id, denunciante_id);
create index mensagem_recorte_alvo_idx on public.mensagem_recorte (alvo_perfil_id);

-- Conversa sem ninguém dentro (as duas contas apagadas) some junto com as mensagens.
create function private.limpar_conversa_vazia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.conversa_participante where conversa_id = old.conversa_id) then
    delete from public.conversa where id = old.conversa_id;
  end if;
  return old;
end;
$$;
create trigger conversa_participante_vazia after delete on public.conversa_participante
  for each row execute function private.limpar_conversa_vazia();

-- Limpeza horária dos recortes vencidos.
select cron.schedule('limpar-recortes-mensagem', '23 * * * *', 'delete from public.mensagem_recorte where retido_ate < now()');

-- ---------------------------------------------------------------------------
-- Auxiliares (private)
-- ---------------------------------------------------------------------------
create function private.bloqueados(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bloqueio b
                  where (b.quem = p_a and b.bloqueado = p_b) or (b.quem = p_b and b.bloqueado = p_a));
$$;

-- A segue B, B segue A, os dois ativos e sem bloqueio.
create function private.sao_mutuos(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and p_a <> p_b
     and exists (select 1 from public.seguidor s where s.seguidor_id = p_a and s.seguido_id = p_b)
     and exists (select 1 from public.seguidor s where s.seguidor_id = p_b and s.seguido_id = p_a)
     and exists (select 1 from public.perfil x where x.id = p_a and x.status = 'ativo')
     and exists (select 1 from public.perfil x where x.id = p_b and x.status = 'ativo')
     and not private.bloqueados(p_a, p_b);
$$;

create function private.texto_mensagem(p_texto text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(replace(coalesce(p_texto, ''), E'\r', ''));
begin
  if char_length(v) < 1 or char_length(v) > 1000 or v ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'texto_invalido';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bloqueio
-- ---------------------------------------------------------------------------
create function public.bloquear(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_id is null or p_id = v_uid or not exists (select 1 from public.perfil where id = p_id and status = 'ativo') then
    raise exception 'acao_invalida';
  end if;
  if not private.consumir_limite('bloquear', 20, 3600) then raise exception 'limite_acoes'; end if;
  insert into public.bloqueio (quem, bloqueado) values (v_uid, p_id) on conflict do nothing;
  -- Rompe o seguimento dos dois lados e some com os Instants que um enviou ao outro.
  delete from public.seguidor
   where (seguidor_id = v_uid and seguido_id = p_id) or (seguidor_id = p_id and seguido_id = v_uid);
  delete from public.instant_destinatario d using public.instant i
   where i.id = d.instant_id
     and ((i.autor_id = p_id and d.destinatario_id = v_uid) or (i.autor_id = v_uid and d.destinatario_id = p_id));
end;
$$;

create function public.desbloquear(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  delete from public.bloqueio where quem = v_uid and bloqueado = p_id;
end;
$$;

create function public.listar_bloqueios() returns table (perfil_id uuid, usuario text, nome text, desde timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return query
    select p.id, p.usuario, p.nome, b.criado_em
      from public.bloqueio b join public.perfil p on p.id = b.bloqueado and p.status = 'ativo'
     where b.quem = auth.uid()
     order by b.criado_em desc, p.id
     limit 200;
end;
$$;

-- Quem foi bloqueado não consegue voltar a seguir, e sem receber aviso: a chamada não faz nada.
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
  if private.bloqueados(v_uid, p_id) then
    return;
  end if;
  insert into public.seguidor (seguidor_id, seguido_id) values (v_uid, p_id) on conflict do nothing;
end;
$$;

-- Menções: quem bloqueou (ou foi bloqueado) não é marcado. Só muda o filtro das duas funções (resto igual ao ticket 32).
create or replace function private.registrar_mencoes(p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_novos uuid[];
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor
     and not private.bloqueados(p_autor, p.id);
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

create or replace function private.registrar_mencoes_comentario(p_comentario uuid, p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_total integer;
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor
     and not private.bloqueados(p_autor, p.id);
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

-- ---------------------------------------------------------------------------
-- Conversas
-- ---------------------------------------------------------------------------
-- Abre (ou retoma) a conversa com uma pessoa. Quem não pode ser contactada (não é mútua, bloqueio, conta inativa,
-- não existe) responde sempre o mesmo erro, sem revelar o motivo.
create function public.iniciar_conversa(p_perfil uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_menor uuid; v_maior uuid; v_id uuid;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_perfil is null or p_perfil = v_uid then raise exception 'conversa_indisponivel'; end if;
  v_menor := least(v_uid, p_perfil); v_maior := greatest(v_uid, p_perfil);
  select c.id into v_id from public.conversa c
   where c.tipo = 'direta' and c.par_menor = v_menor and c.par_maior = v_maior;
  if found then return v_id; end if;

  if not private.sao_mutuos(v_uid, p_perfil) then raise exception 'conversa_indisponivel'; end if;
  if (select count(*) from public.conversa_participante where perfil_id = v_uid) >= 200 then
    raise exception 'limite_conversas';
  end if;
  -- Limite diário contado nas próprias conversas (a janela fixa de consumir_limite é limpa a cada hora).
  if (select count(*) from public.conversa c where c.criada_por = v_uid and c.criada_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_conversas';
  end if;

  begin
    insert into public.conversa (tipo, par_menor, par_maior, criada_por) values ('direta', v_menor, v_maior, v_uid) returning id into v_id;
    insert into public.conversa_participante (conversa_id, perfil_id) values (v_id, v_uid), (v_id, p_perfil);
  exception when unique_violation then
    select c.id into v_id from public.conversa c
     where c.tipo = 'direta' and c.par_menor = v_menor and c.par_maior = v_maior;
  end;
  return v_id;
end;
$$;

create function public.enviar_mensagem(p_conversa uuid, p_id_cliente uuid, p_texto text, p_resposta_a bigint default null)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text; v_id bigint; v_outro uuid; v_c public.conversa;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_conversa is null or p_id_cliente is null then raise exception 'mensagem_invalida'; end if;
  v_texto := private.texto_mensagem(p_texto);

  -- Repetição do mesmo envio: devolve a mensagem que já existe.
  select m.id into v_id from public.mensagem m
   where m.autor_id = v_uid and m.id_cliente = p_id_cliente and m.conversa_id = p_conversa;
  if found then return v_id; end if;

  if not private.consumir_limite('mensagem', 30, 60) then raise exception 'limite_mensagens'; end if;

  select c.* into v_c
    from public.conversa c
    join public.conversa_participante p on p.conversa_id = c.id and p.perfil_id = v_uid
         and p.saiu_em is null and p.pode_enviar
   where c.id = p_conversa;
  if not found then raise exception 'conversa_indisponivel'; end if;
  if v_c.tipo = 'direta' then
    select p.perfil_id into v_outro from public.conversa_participante p
     where p.conversa_id = p_conversa and p.perfil_id <> v_uid;
    if v_outro is null or not private.sao_mutuos(v_uid, v_outro) then raise exception 'conversa_indisponivel'; end if;
  end if;
  if p_resposta_a is not null and not exists
     (select 1 from public.mensagem r where r.id = p_resposta_a and r.conversa_id = p_conversa) then
    raise exception 'mensagem_invalida';
  end if;

  begin
    insert into public.mensagem (id_cliente, conversa_id, autor_id, texto, resposta_a)
    values (p_id_cliente, p_conversa, v_uid, v_texto, p_resposta_a) returning id into v_id;
  exception when unique_violation then
    select m.id into v_id from public.mensagem m where m.autor_id = v_uid and m.id_cliente = p_id_cliente;
    return v_id;
  end;
  update public.conversa set ultima_mensagem_em = now() where id = p_conversa;
  update public.conversa_participante set nao_lidas = nao_lidas + 1
   where conversa_id = p_conversa and perfil_id <> v_uid and saiu_em is null;
  update public.conversa_participante set lido_ate = v_id, nao_lidas = 0
   where conversa_id = p_conversa and perfil_id = v_uid;
  return v_id;
end;
$$;

create function public.listar_conversas(
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 30
)
returns table (
  conversa_id uuid, outro_id uuid, outro_usuario text, outro_nome text, outro_indisponivel boolean,
  ultima_id bigint, ultimo_texto text, ultima_removida boolean, ultima_minha boolean, ultima_em timestamptz,
  nao_lidas integer, silenciada boolean, pode_enviar boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return query
  select c.id, o.perfil_id,
         case when op.status = 'ativo' then op.usuario end,
         case when op.status = 'ativo' then op.nome end,
         (op.id is null or op.status <> 'ativo'),
         u.id, left(u.texto, 120), (u.removida_em is not null), (u.autor_id = v_uid), c.ultima_mensagem_em,
         p.nao_lidas, p.silenciada,
         coalesce(op.status = 'ativo' and p.pode_enviar and private.sao_mutuos(v_uid, op.id), false)
    from public.conversa_participante p
    join public.conversa c on c.id = p.conversa_id
    left join public.conversa_participante o on o.conversa_id = c.id and o.perfil_id <> v_uid
    left join public.perfil op on op.id = o.perfil_id
    cross join lateral (
      select m.* from public.mensagem m
       where m.conversa_id = c.id and m.id > p.oculta_ate order by m.id desc limit 1) u
   where p.perfil_id = v_uid and p.saiu_em is null
     and (p_cursor_em is null or (c.ultima_mensagem_em, c.id) < (p_cursor_em, p_cursor_id))
   order by c.ultima_mensagem_em desc, c.id desc
   limit greatest(1, least(coalesce(p_limite, 30), 50));
end;
$$;

create function public.estado_conversa(p_conversa uuid)
returns table (
  outro_id uuid, outro_usuario text, outro_nome text, outro_indisponivel boolean, pode_enviar boolean,
  silenciada boolean, nao_lidas integer, outro_lido_ate bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return query
  select o.perfil_id,
         case when op.status = 'ativo' then op.usuario end,
         case when op.status = 'ativo' then op.nome end,
         (op.id is null or op.status <> 'ativo'),
         coalesce(op.status = 'ativo' and p.pode_enviar and private.sao_mutuos(v_uid, op.id), false),
         p.silenciada, p.nao_lidas,
         -- "Visto": só aparece se as duas pessoas mantêm a confirmação ligada.
         case when coalesce((select mp.confirmar_leitura from public.mensagem_preferencia mp where mp.perfil_id = v_uid), true)
                and coalesce((select mp.confirmar_leitura from public.mensagem_preferencia mp where mp.perfil_id = o.perfil_id), true)
              then o.lido_ate end
    from public.conversa_participante p
    left join public.conversa_participante o on o.conversa_id = p.conversa_id and o.perfil_id <> v_uid
    left join public.perfil op on op.id = o.perfil_id
   where p.conversa_id = p_conversa and p.perfil_id = v_uid and p.saiu_em is null;
  if not found then raise exception 'conversa_indisponivel'; end if;
end;
$$;

-- Duas formas de uso: página mais antiga (p_antes) ou só o que mudou (p_depois = maior id já visto,
-- p_desde = maior atualizada_em já vista; devolve mensagens novas, editadas ou apagadas).
create function public.listar_mensagens(
  p_conversa uuid, p_antes bigint default null, p_depois bigint default null, p_desde timestamptz default null,
  p_limite integer default 50
)
returns table (
  id bigint, minha boolean, texto text, resposta_a bigint, resposta_texto text, resposta_removida boolean,
  criada_em timestamptz, editada_em timestamptz, removida_em timestamptz, atualizada_em timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_oculta bigint;
  v_lim integer := greatest(1, least(coalesce(p_limite, 50), 100));
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select p.oculta_ate into v_oculta from public.conversa_participante p
   where p.conversa_id = p_conversa and p.perfil_id = v_uid and p.saiu_em is null;
  if not found then raise exception 'conversa_indisponivel'; end if;

  if p_depois is not null or p_desde is not null then
    return query
    select m.id, coalesce(m.autor_id = v_uid, false), m.texto, m.resposta_a, left(r.texto, 100), (r.removida_em is not null),
           m.criada_em, m.editada_em, m.removida_em, m.atualizada_em
      from public.mensagem m left join public.mensagem r on r.id = m.resposta_a
     where m.conversa_id = p_conversa and m.id > v_oculta
       and ((p_depois is not null and m.id > p_depois) or (p_desde is not null and m.atualizada_em > p_desde))
     order by m.id asc
     limit v_lim;
  else
    return query
    select m.id, coalesce(m.autor_id = v_uid, false), m.texto, m.resposta_a, left(r.texto, 100), (r.removida_em is not null),
           m.criada_em, m.editada_em, m.removida_em, m.atualizada_em
      from public.mensagem m left join public.mensagem r on r.id = m.resposta_a
     where m.conversa_id = p_conversa and m.id > v_oculta and (p_antes is null or m.id < p_antes)
     order by m.id desc
     limit v_lim;
  end if;
end;
$$;

create function public.marcar_lida(p_conversa uuid, p_ate bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ate is null or p_ate < 0 then raise exception 'mensagem_invalida'; end if;
  update public.conversa_participante p
     set lido_ate = greatest(p.lido_ate, least(p_ate, (select coalesce(max(m.id), 0) from public.mensagem m where m.conversa_id = p_conversa)))
   where p.conversa_id = p_conversa and p.perfil_id = v_uid and p.saiu_em is null;
  if not found then raise exception 'conversa_indisponivel'; end if;
  update public.conversa_participante p
     set nao_lidas = (select count(*) from public.mensagem m
                       where m.conversa_id = p.conversa_id and m.id > greatest(p.lido_ate, p.oculta_ate)
                         and m.autor_id is distinct from v_uid and m.removida_em is null)
   where p.conversa_id = p_conversa and p.perfil_id = v_uid;
end;
$$;

create function public.mensagens_nao_lidas() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return (select coalesce(sum(p.nao_lidas), 0)::integer from public.conversa_participante p
           where p.perfil_id = auth.uid() and p.saiu_em is null and not p.silenciada);
end;
$$;

create function public.editar_mensagem(p_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_texto text;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  v_texto := private.texto_mensagem(p_texto);
  if not private.consumir_limite('mensagem', 30, 60) then raise exception 'limite_mensagens'; end if;
  update public.mensagem
     set texto = v_texto, editada_em = now(), atualizada_em = now()
   where id = p_id and autor_id = v_uid and removida_em is null and criada_em > now() - interval '30 minutes';
  if not found then raise exception 'mensagem_nao_editavel'; end if;
end;
$$;

create function public.apagar_mensagem(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_c uuid;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  update public.mensagem set texto = null, removida_em = now(), atualizada_em = now()
   where id = p_id and autor_id = v_uid and removida_em is null
   returning conversa_id into v_c;
  if v_c is null then return; end if;
  update public.conversa_participante p
     set nao_lidas = (select count(*) from public.mensagem m
                       where m.conversa_id = p.conversa_id and m.id > greatest(p.lido_ate, p.oculta_ate)
                         and m.autor_id is distinct from p.perfil_id and m.removida_em is null)
   where p.conversa_id = v_c and p.perfil_id <> v_uid;
end;
$$;

create function public.ocultar_conversa(p_conversa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_max bigint;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select coalesce(max(m.id), 0) into v_max from public.mensagem m where m.conversa_id = p_conversa;
  update public.conversa_participante
     set oculta_ate = v_max, lido_ate = greatest(lido_ate, v_max), nao_lidas = 0
   where conversa_id = p_conversa and perfil_id = v_uid and saiu_em is null;
  if not found then raise exception 'conversa_indisponivel'; end if;
end;
$$;

create function public.silenciar_conversa(p_conversa uuid, p_silenciar boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  update public.conversa_participante set silenciada = coalesce(p_silenciar, false)
   where conversa_id = p_conversa and perfil_id = auth.uid() and saiu_em is null;
  if not found then raise exception 'conversa_indisponivel'; end if;
end;
$$;

create function public.minha_config_mensagens() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select confirmar_leitura from public.mensagem_preferencia where perfil_id = auth.uid()), true);
end;
$$;

create function public.definir_confirmar_leitura(p_ativo boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ativo is null then raise exception 'acao_invalida'; end if;
  insert into public.mensagem_preferencia (perfil_id, confirmar_leitura) values (auth.uid(), p_ativo)
  on conflict (perfil_id) do update set confirmar_leitura = excluded.confirmar_leitura;
end;
$$;

-- Denúncia de mensagem: guarda um recorte (até 20 mensagens, terminando na denunciada) por 30 dias.
create function public.denunciar_mensagem(p_mensagem bigint, p_motivo public.motivo_denuncia, p_detalhe text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_det text; v_conv uuid; v_autor uuid; v_oculta bigint; v_rec uuid;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_mensagem is null or p_motivo is null then raise exception 'denuncia_invalida'; end if;
  v_det := nullif(btrim(coalesce(p_detalhe, '')), '');
  if v_det is not null and (char_length(v_det) > 300 or v_det ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') then
    raise exception 'texto_invalido';
  end if;
  if not private.consumir_limite('denunciar', 10, 3600) then raise exception 'limite_denuncias'; end if;

  select m.conversa_id, m.autor_id, p.oculta_ate into v_conv, v_autor, v_oculta
    from public.mensagem m
    join public.conversa_participante p on p.conversa_id = m.conversa_id and p.perfil_id = v_uid and p.saiu_em is null
   where m.id = p_mensagem and m.id > p.oculta_ate and m.removida_em is null
     and m.autor_id is not null and m.autor_id <> v_uid
     and exists (select 1 from public.perfil a where a.id = m.autor_id and a.status = 'ativo');
  if not found then raise exception 'alvo_nao_encontrado'; end if;

  if exists (select 1 from public.mensagem_recorte r
              join public.denuncia d on d.alvo_tipo = 'mensagem' and d.alvo_id = r.id and d.status = 'aberta'
             where r.mensagem_id = p_mensagem and r.denunciante_id = v_uid) then
    return;
  end if;

  insert into public.mensagem_recorte (mensagem_id, denunciante_id, alvo_perfil_id, mensagens, retido_ate)
  values (p_mensagem, v_uid, v_autor,
          coalesce((select jsonb_agg(x.j order by x.id)
                      from (select m2.id,
                                   jsonb_build_object('id', m2.id, 'autor', a.usuario, 'criada_em', m2.criada_em, 'texto', m2.texto) as j
                              from public.mensagem m2 left join public.perfil a on a.id = m2.autor_id
                             where m2.conversa_id = v_conv and m2.id <= p_mensagem and m2.id > v_oculta
                               and m2.removida_em is null
                             order by m2.id desc limit 20) x), '[]'::jsonb),
          now() + interval '30 days')
  returning id into v_rec;
  insert into public.denuncia (denunciante_id, alvo_tipo, alvo_id, alvo_perfil_id, motivo, detalhe)
  values (v_uid, 'mensagem', v_rec, v_autor, p_motivo, v_det);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function private.bloqueados(uuid, uuid), private.sao_mutuos(uuid, uuid), private.texto_mensagem(text),
  private.limpar_conversa_vazia() from public, anon, authenticated;

revoke all on function
  public.bloquear(uuid), public.desbloquear(uuid), public.listar_bloqueios(),
  public.iniciar_conversa(uuid), public.enviar_mensagem(uuid, uuid, text, bigint),
  public.listar_conversas(timestamptz, uuid, integer), public.estado_conversa(uuid),
  public.listar_mensagens(uuid, bigint, bigint, timestamptz, integer), public.marcar_lida(uuid, bigint),
  public.mensagens_nao_lidas(), public.editar_mensagem(bigint, text), public.apagar_mensagem(bigint),
  public.ocultar_conversa(uuid), public.silenciar_conversa(uuid, boolean), public.minha_config_mensagens(),
  public.definir_confirmar_leitura(boolean), public.denunciar_mensagem(bigint, public.motivo_denuncia, text)
  from public, anon, authenticated;
grant execute on function
  public.bloquear(uuid), public.desbloquear(uuid), public.listar_bloqueios(),
  public.iniciar_conversa(uuid), public.enviar_mensagem(uuid, uuid, text, bigint),
  public.listar_conversas(timestamptz, uuid, integer), public.estado_conversa(uuid),
  public.listar_mensagens(uuid, bigint, bigint, timestamptz, integer), public.marcar_lida(uuid, bigint),
  public.mensagens_nao_lidas(), public.editar_mensagem(bigint, text), public.apagar_mensagem(bigint),
  public.ocultar_conversa(uuid), public.silenciar_conversa(uuid, boolean), public.minha_config_mensagens(),
  public.definir_confirmar_leitura(boolean), public.denunciar_mensagem(bigint, public.motivo_denuncia, text)
  to authenticated;
