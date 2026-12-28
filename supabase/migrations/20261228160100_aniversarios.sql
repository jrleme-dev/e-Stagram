-- Ticket 69: aniversários. Data de nascimento (só dia e mês, opcional, da própria pessoa), menu "Aniversariantes do mês" e
-- cartão animado no feed Geral no dia do aniversário. Decisões do dono (28/12/2026, grill Q1 a Q15):
--  * A data só aparece para quem tem seguimento mútuo com a pessoa (e para ela mesma): perfil, menu do mês, cartão e aviso.
--  * O cartão do dia é um post de sistema criado pelo pg_cron às 00:05 (Brasília); 3 ou mais no mesmo dia viram um cartão agrupado.
--  * Um cartão por pessoa por ano. Quem salva a data de hoje ganha o cartão na hora (uma vez por ano). 3 alterações em 30 dias.
--  * O cartão fica no Geral até as 23:59 do dia e é apagado (com reações e comentários) 3 dias depois. A animação toca uma
--    vez por pessoa (o "já viu" fica no banco, vale na web e no Android).
-- Tabelas no schema private (fora da API), com RLS ligada e sem política: só as funções abaixo leem e gravam.
-- Pede manutenção ligada ao aplicar (recria feed_posts, post_visivel e a política de leitura de post).

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table private.aniversario (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  mes smallint not null check (mes between 1 and 12),
  dia smallint not null check (dia between 1 and 31),
  atualizado_em timestamptz not null default now(),
  -- dia 29 só em fevereiro; 31 só nos meses de 31 dias
  check (dia <= case when mes = 2 then 29 when mes in (4, 6, 9, 11) then 30 else 31 end)
);
alter table private.aniversario enable row level security;
revoke all on private.aniversario from public, anon, authenticated;

-- Cada gravação que muda a data (não conta apagar): base do teto de 3 em 30 dias.
create table private.aniversario_alteracao (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index aniversario_alteracao_idx on private.aniversario_alteracao (perfil_id, criado_em desc);
alter table private.aniversario_alteracao enable row level security;
revoke all on private.aniversario_alteracao from public, anon, authenticated;

-- Um cartão por pessoa por ano, mesmo depois de o post ser apagado (sem chave estrangeira para o post).
create table private.aniversario_ano (
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  ano smallint not null,
  criado_em timestamptz not null default now(),
  primary key (perfil_id, ano)
);
alter table private.aniversario_ano enable row level security;
revoke all on private.aniversario_ano from public, anon, authenticated;

create table private.aniversario_cartao (
  post_id uuid primary key references public.post (id) on delete cascade,
  dia date not null,
  criado_em timestamptz not null default now()
);
create index aniversario_cartao_dia_idx on private.aniversario_cartao (dia);
alter table private.aniversario_cartao enable row level security;
revoke all on private.aniversario_cartao from public, anon, authenticated;

create table private.aniversario_cartao_pessoa (
  post_id uuid not null references private.aniversario_cartao (post_id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  oculto boolean not null default false,
  primary key (post_id, perfil_id)
);
create index aniversario_cartao_pessoa_perfil_idx on private.aniversario_cartao_pessoa (perfil_id);
alter table private.aniversario_cartao_pessoa enable row level security;
revoke all on private.aniversario_cartao_pessoa from public, anon, authenticated;

-- "Já viu a animação": uma linha por cartão e pessoa.
create table private.aniversario_cartao_visto (
  post_id uuid not null references private.aniversario_cartao (post_id) on delete cascade,
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  visto_em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);
create index aniversario_cartao_visto_perfil_idx on private.aniversario_cartao_visto (perfil_id);
alter table private.aniversario_cartao_visto enable row level security;
revoke all on private.aniversario_cartao_visto from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções de apoio
-- ---------------------------------------------------------------------------
-- Dia da comemoração no ano: quem faz 29/02 comemora em 28/02 nos anos não bissextos.
create function private.aniversario_data(p_mes integer, p_dia integer, p_ano integer) returns date
language sql immutable set search_path = '' as $$
  select case when p_mes = 2 and p_dia = 29 and not ((p_ano % 4 = 0 and p_ano % 100 <> 0) or p_ano % 400 = 0)
              then make_date(p_ano, 2, 28)
              else make_date(p_ano, p_mes, p_dia) end;
$$;

-- O cartão é visível para quem está logado quando pelo menos uma pessoa dele, não oculta e ativa, é a própria pessoa ou tem
-- seguimento mútuo com ela. Post que não é cartão: sempre verdadeiro.
create function private.aniversario_cartao_ok(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.aniversario_cartao c where c.post_id = p_post)
      or exists (select 1
                   from private.aniversario_cartao_pessoa x
                   join public.perfil a on a.id = x.perfil_id and a.status = 'ativo' and a.anonimizado_em is null
                  where x.post_id = p_post and not x.oculto and auth.uid() is not null
                    and (a.id = auth.uid() or private.sao_mutuos(auth.uid(), a.id)));
$$;

-- Dados do cartão para o feed (null = não é cartão; {"oculto": true} = é cartão mas não aparece nesta aba ou para esta pessoa).
-- Geral: só no dia. Detalhe: até a limpeza. Seguindo e perfil: nunca.
create function private.aniversario_aviso(p_post uuid, p_aba text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_dia date; v_uid uuid := auth.uid(); v_pessoas jsonb;
begin
  select c.dia into v_dia from private.aniversario_cartao c where c.post_id = p_post;
  if not found then return null; end if;
  if v_uid is null or not private.membro_ativo()
     or p_aba not in ('geral', 'detalhe') or (p_aba = 'geral' and v_dia <> private.agenda_hoje()) then
    return jsonb_build_object('oculto', true);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'usuario', a.usuario, 'nome', a.nome,
                                               'avatar_path', a.avatar_path, 'eu', a.id = v_uid) order by a.nome, a.id), '[]'::jsonb)
    into v_pessoas
    from private.aniversario_cartao_pessoa x
    join public.perfil a on a.id = x.perfil_id and a.status = 'ativo' and a.anonimizado_em is null
   where x.post_id = p_post and not x.oculto and (a.id = v_uid or private.sao_mutuos(v_uid, a.id));
  if jsonb_array_length(v_pessoas) = 0 then
    return jsonb_build_object('oculto', true);
  end if;
  return jsonb_build_object('dia', v_dia, 'pessoas', v_pessoas,
                            'visto', exists (select 1 from private.aniversario_cartao_visto v where v.post_id = p_post and v.perfil_id = v_uid));
end;
$$;

-- Cria o cartão (individual com 1 pessoa, agrupado com várias), o registro do ano e os avisos para os mútuos.
create function private.aniversario_criar_cartao(p_perfis uuid[], p_dia date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_post uuid := gen_random_uuid(); v_ano smallint := extract(year from p_dia)::smallint; v_texto text; v_id uuid; v_nome text;
begin
  if p_perfis is null or cardinality(p_perfis) = 0 then return null; end if;
  if cardinality(p_perfis) = 1 then
    select 'Hoje é aniversário de ' || p.nome into v_texto from public.perfil p where p.id = p_perfis[1];
  else
    v_texto := 'Aniversariantes de hoje';
  end if;
  insert into public.post (id, autor_id, texto) values (v_post, p_perfis[1], left(v_texto, 280));
  insert into private.aniversario_cartao (post_id, dia) values (v_post, p_dia);
  foreach v_id in array p_perfis loop
    insert into private.aniversario_cartao_pessoa (post_id, perfil_id) values (v_post, v_id);
    insert into private.aniversario_ano (perfil_id, ano) values (v_id, v_ano) on conflict do nothing;
    select p.nome into v_nome from public.perfil p where p.id = v_id;
    -- Aviso para quem tem seguimento mútuo com a pessoa (sem push), exceto quem silenciou a pessoa.
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, texto)
    select d.id, 'aniversario', v_id, v_post, left('Hoje é aniversário de ' || v_nome, 300)
      from public.perfil d
     where d.status = 'ativo' and d.anonimizado_em is null and d.id <> v_id
       and private.sao_mutuos(d.id, v_id)
       and not exists (select 1 from public.instant_silenciado s where s.quem_id = d.id and s.silenciado_id = v_id);
  end loop;
  return v_post;
end;
$$;

-- Rotina diária (pg_cron, 00:05 de Brasília, com reforço às 06:05): cria os cartões de hoje. Idempotente.
create function private.aniversario_gerar_cartoes() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_hoje date := private.agenda_hoje(); v_ano integer := extract(year from private.agenda_hoje()); v_ids uuid[]; v_id uuid; v_n integer := 0;
begin
  select array_agg(a.perfil_id order by a.perfil_id) into v_ids
    from private.aniversario a
    join public.perfil p on p.id = a.perfil_id and p.status = 'ativo' and p.anonimizado_em is null
   where private.aniversario_data(a.mes, a.dia, v_ano) = v_hoje
     and not exists (select 1 from private.aniversario_ano y where y.perfil_id = a.perfil_id and y.ano = v_ano);
  if v_ids is null then return 0; end if;
  if cardinality(v_ids) >= 3 then
    perform private.aniversario_criar_cartao(v_ids, v_hoje);
    return 1;
  end if;
  foreach v_id in array v_ids loop
    perform private.aniversario_criar_cartao(array[v_id], v_hoje);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Limpeza diária: cartões com mais de 3 dias saem (reações, comentários e avisos vão junto, em cascata).
create function private.aniversario_limpar() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  delete from public.post p using private.aniversario_cartao c
   where c.post_id = p.id and c.dia < private.agenda_hoje() - 3;
  get diagnostics v_n = row_count;
  delete from private.aniversario_ano where ano < extract(year from private.agenda_hoje())::smallint - 1;
  delete from private.aniversario_alteracao where criado_em < now() - interval '60 days';
  return v_n;
end;
$$;

-- Quem faz o cartão (autor) não o edita nem o remove: o cartão é do sistema. Quem quer sumir com o seu usa
-- public.aniversario_ocultar_cartao. A rotina (sem JWT) e a moderação (outra pessoa) seguem livres.
create function private.post_cartao_protegido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and old.autor_id = auth.uid()
     and exists (select 1 from private.aniversario_cartao c where c.post_id = old.id) then
    raise exception 'post_nao_encontrado';
  end if;
  return new;
end;
$$;
create trigger post_cartao_protegido before update on public.post
  for each row when (new.texto is distinct from old.texto or new.removido_em is distinct from old.removido_em or new.tema is distinct from old.tema)
  execute function private.post_cartao_protegido();

-- Anonimizar um membro apaga a data e os registros dele (a exclusão da conta já apaga em cascata).
create function private.aniversario_limpar_dados_membro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.aniversario where perfil_id = new.id;
  delete from private.aniversario_alteracao where perfil_id = new.id;
  delete from private.aniversario_cartao_pessoa where perfil_id = new.id;
  delete from private.aniversario_cartao_visto where perfil_id = new.id;
  return null;
end;
$$;
create trigger perfil_aniversario_anonimizado after update of anonimizado_em on public.perfil
  for each row when (old.anonimizado_em is null and new.anonimizado_em is not null)
  execute function private.aniversario_limpar_dados_membro();

-- ---------------------------------------------------------------------------
-- Visibilidade: o cartão obedece a regra de mútuos em todos os caminhos (leitura direta, feed, comentários, reações).
-- ---------------------------------------------------------------------------
drop policy post_select on public.post;
create policy post_select on public.post for select to authenticated
  using (
    (select private.membro_ativo())
    and removido_em is null
    and exists (select 1 from public.perfil a where a.id = autor_id and a.status = 'ativo')
    and private.aniversario_cartao_ok(id)
  );

create or replace function private.post_visivel(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post p join public.perfil a on a.id = p.autor_id
                  where p.id = p_post and p.removido_em is null and a.status = 'ativo')
     and private.aniversario_cartao_ok(p_post);
$$;

-- ---------------------------------------------------------------------------
-- Funções públicas (RPC)
-- ---------------------------------------------------------------------------
-- Salva a minha data (dia e mês). Sem mudança = sem custo. Se for hoje e ainda não houve cartão este ano, o cartão sai na hora.
create function public.aniversario_definir(p_mes integer, p_dia integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hoje date := private.agenda_hoje();
  v_ano integer := extract(year from private.agenda_hoje());
  v_atual private.aniversario;
  v_cartao boolean := false;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_mes is null or p_dia is null or p_mes not between 1 and 12 or p_dia not between 1 and 31
     or p_dia > (case when p_mes = 2 then 29 when p_mes in (4, 6, 9, 11) then 30 else 31 end) then
    raise exception 'aniversario_invalido';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('aniv:' || v_uid::text, 0));
  select * into v_atual from private.aniversario where perfil_id = v_uid;
  if found and v_atual.mes = p_mes and v_atual.dia = p_dia then
    return jsonb_build_object('mes', p_mes, 'dia', p_dia, 'cartao', false);
  end if;
  if (select count(*) from private.aniversario_alteracao
       where perfil_id = v_uid and criado_em > now() - interval '30 days') >= 3 then
    raise exception 'limite_aniversario';
  end if;
  insert into private.aniversario (perfil_id, mes, dia) values (v_uid, p_mes, p_dia)
  on conflict (perfil_id) do update set mes = excluded.mes, dia = excluded.dia, atualizado_em = now();
  insert into private.aniversario_alteracao (perfil_id) values (v_uid);
  if private.aniversario_data(p_mes, p_dia, v_ano) = v_hoje
     and not exists (select 1 from private.aniversario_ano y where y.perfil_id = v_uid and y.ano = v_ano) then
    perform private.aniversario_criar_cartao(array[v_uid], v_hoje);
    v_cartao := true;
  end if;
  return jsonb_build_object('mes', p_mes, 'dia', p_dia, 'cartao', v_cartao);
end;
$$;

-- Apaga a minha data (não conta no teto) e some com o meu cartão deste ano, se houver.
create function public.aniversario_remover() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  delete from private.aniversario where perfil_id = v_uid;
  update private.aniversario_cartao_pessoa set oculto = true where perfil_id = v_uid and not oculto;
end;
$$;

-- A data de uma pessoa: só a própria e quem tem seguimento mútuo com ela enxergam; os outros recebem zero linhas.
create function public.aniversario_do_perfil(p_perfil uuid) returns table (mes smallint, dia smallint)
language sql stable security definer set search_path = '' as $$
  select a.mes, a.dia
    from private.aniversario a
    join public.perfil p on p.id = a.perfil_id and p.status = 'ativo' and p.anonimizado_em is null
   where a.perfil_id = p_perfil and (select private.membro_ativo())
     and (a.perfil_id = auth.uid() or private.sao_mutuos(auth.uid(), a.perfil_id));
$$;

-- Menu "Aniversariantes do mês": eu e meus mútuos, por dia. `post_id` só no dia de hoje (atalho para o cartão).
create function public.aniversariantes_do_mes(p_ano integer, p_mes integer)
returns table (perfil_id uuid, usuario text, nome text, avatar_path text, dia smallint, eu boolean, hoje boolean, post_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_hoje date := private.agenda_hoje();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_mes is null or p_mes not between 1 and 12 or p_ano is null or p_ano not between 2020 and 2100 then
    raise exception 'aniversario_invalido';
  end if;
  return query
  select p.id, p.usuario, p.nome, p.avatar_path,
         extract(day from private.aniversario_data(a.mes, a.dia, p_ano))::smallint,
         p.id = v_uid,
         private.aniversario_data(a.mes, a.dia, p_ano) = v_hoje,
         case when private.aniversario_data(a.mes, a.dia, p_ano) = v_hoje then
           (select x.post_id from private.aniversario_cartao_pessoa x
              join private.aniversario_cartao c on c.post_id = x.post_id
             where x.perfil_id = p.id and not x.oculto and c.dia = v_hoje limit 1)
         end
    from private.aniversario a
    join public.perfil p on p.id = a.perfil_id and p.status = 'ativo' and p.anonimizado_em is null
   where a.mes = p_mes and (p.id = v_uid or private.sao_mutuos(v_uid, p.id))
   order by 5, p.nome, p.id
   limit 200;
end;
$$;

-- "Já vi a animação deste cartão" (só quem enxerga o cartão; repetir não muda nada).
create function public.aniversario_marcar_visto(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_post is null or not exists (select 1 from private.aniversario_cartao c where c.post_id = p_post)
     or not private.aniversario_cartao_ok(p_post) then
    raise exception 'alvo_nao_encontrado';
  end if;
  insert into private.aniversario_cartao_visto (post_id, perfil_id) values (p_post, v_uid) on conflict do nothing;
end;
$$;

-- A pessoa some com o próprio cartão (nos agrupados, só o nome dela sai; no individual, o cartão some para todos).
create function public.aniversario_ocultar_cartao(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  update private.aniversario_cartao_pessoa set oculto = true where post_id = p_post and perfil_id = v_uid;
  if not found then
    raise exception 'alvo_nao_encontrado';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Feed: devolve também o cartão de aniversário (última coluna) e esconde o cartão onde não deve aparecer.
-- ---------------------------------------------------------------------------
drop function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer);
create function public.feed_posts(
  p_aba text, p_autor uuid default null, p_post_id uuid default null,
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20)
returns table (id uuid, texto text, criado_em timestamptz, editado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text,
               autor_cargo text, autor_setor text, autor_avatar_path text, imagens jsonb, eh_meu boolean, curtidas integer,
               comentarios integer, eu_curti boolean, evento jsonb, agenda jsonb, tema text, aniversario jsonb)
language sql stable set search_path = '' as $$
  select p.id, p.texto, p.criado_em, p.editado_em,
         p.autor_id, a.usuario, a.nome, a.cargo, a.setor, a.avatar_path,
         coalesce((
           select jsonb_agg(jsonb_build_object('path', i.arquivo_path, 'largura', i.largura,
                                               'altura', i.altura, 'alt', i.texto_alt) order by i.posicao)
             from public.post_imagem i where i.post_id = p.id
         ), '[]'::jsonb),
         p.autor_id = (select auth.uid()) and an.j is null,
         p.curtidas_total, p.comentarios_total,
         exists (select 1 from public.curtida c where c.post_id = p.id and c.perfil_id = (select auth.uid())),
         case when ev.id is null then null else jsonb_build_object(
           'id', ev.id, 'titulo', ev.titulo, 'inicio', ev.inicio, 'fim', ev.fim, 'termina_em', ev.termina_em, 'dia_inteiro', ev.dia_inteiro,
           'local', ev."local", 'estado', ev.estado, 'trecho', left(ev.descricao, 200),
           'instante_vespera', private.evento_instante(ev.inicio, ev.dia_inteiro, 'vespera'),
           'instante_no_dia', private.evento_instante(ev.inicio, ev.dia_inteiro, 'no_dia'),
           'meu_lembrete', (select jsonb_build_object('vespera', l.na_vespera, 'no_dia', l.no_dia)
                              from public.evento_lembrete l
                             where l.evento_id = ev.id and l.perfil_id = (select auth.uid()))) end,
         ag.j,
         p.tema,
         case when an.j ->> 'oculto' is null then an.j end
    from public.post p
    join public.perfil a on a.id = p.autor_id
    left join public.evento ev on ev.id = p.evento_id
    left join lateral (select private.agenda_aviso(p.agenda_id, p_aba) as j where p.agenda_id is not null) ag on true
    left join lateral (select private.aniversario_aviso(p.id, p_aba) as j) an on true
   where p.removido_em is null
     and (p.evento_id is null
          or (ev.id is not null and case p_aba
                when 'geral' then ev.no_feed_ate > now()
                when 'detalhe' then true
                else false end))
     and (p.agenda_id is null or ag.j is not null)
     and (an.j is null or an.j ->> 'oculto' is null)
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

-- ---------------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------------
-- Contagem de "posts novos": o cartão de aniversário só conta onde aparece (Geral, no dia) e para quem pode vê-lo
-- (a leitura de public.post já passa por post_select, que exige aniversario_cartao_ok).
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
       and (p.agenda_id is null or (p_aba = 'geral' and private.agenda_aviso(p.agenda_id, 'geral') is not null))
       and coalesce(private.aniversario_aviso(p.id, p_aba) ->> 'oculto', '') = ''
       and case p_aba
             when 'geral' then true
             when 'seguindo' then exists (select 1 from public.seguidor s
                                           where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.autor_id)
             else false
           end
     limit 99
  ) t;
$$;

-- Data informada no cadastro (campo opcional, vem nos metadados do signUp): vira o aniversário da pessoa e os metadados são
-- limpos, para não ficar uma segunda cópia da data em auth.users. Dispara depois de cadastro_concluir (ordem alfabética), que
-- cria o perfil. Qualquer falha é engolida: o aniversário é opcional e nunca pode derrubar um cadastro.
create function private.aniversario_do_cadastro() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_mes integer; v_dia integer; v_meta jsonb := new.raw_user_meta_data;
begin
  begin
    if (v_meta ->> 'aniversario_mes') ~ '^[0-9]{1,2}$' and (v_meta ->> 'aniversario_dia') ~ '^[0-9]{1,2}$' then
      v_mes := (v_meta ->> 'aniversario_mes')::integer;
      v_dia := (v_meta ->> 'aniversario_dia')::integer;
      if v_mes between 1 and 12 and v_dia between 1 and (case when v_mes = 2 then 29 when v_mes in (4, 6, 9, 11) then 30 else 31 end) then
        insert into private.aniversario (perfil_id, mes, dia) values (new.id, v_mes, v_dia) on conflict do nothing;
      end if;
    end if;
    if v_meta ? 'aniversario_mes' or v_meta ? 'aniversario_dia' then
      update auth.users set raw_user_meta_data = raw_user_meta_data - 'aniversario_mes' - 'aniversario_dia' where id = new.id;
    end if;
  exception when others then
    null;
  end;
  return null;
end;
$$;
create trigger zz_aniversario_do_cadastro after insert on auth.users
  for each row execute function private.aniversario_do_cadastro();

revoke all on function
  private.aniversario_data(integer, integer, integer), private.aniversario_cartao_ok(uuid), private.aniversario_aviso(uuid, text),
  private.aniversario_criar_cartao(uuid[], date), private.aniversario_gerar_cartoes(), private.aniversario_limpar(),
  private.post_cartao_protegido(), private.aniversario_limpar_dados_membro(), private.aniversario_do_cadastro()
  from public, anon, authenticated;
-- O feed (security invoker) e a política de leitura de post chamam estas duas como a pessoa logada.
grant execute on function private.aniversario_cartao_ok(uuid), private.aniversario_aviso(uuid, text) to authenticated;

revoke all on function
  public.aniversario_definir(integer, integer), public.aniversario_remover(), public.aniversario_do_perfil(uuid),
  public.aniversariantes_do_mes(integer, integer), public.aniversario_marcar_visto(uuid), public.aniversario_ocultar_cartao(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer)
  from public, anon;
grant execute on function
  public.aniversario_definir(integer, integer), public.aniversario_remover(), public.aniversario_do_perfil(uuid),
  public.aniversariantes_do_mes(integer, integer), public.aniversario_marcar_visto(uuid), public.aniversario_ocultar_cartao(uuid),
  public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer)
  to authenticated;

-- Rotinas (UTC): 03:05 = 00:05 de Brasília; reforço às 09:05 (06:05 em Brasília); limpeza 06:40 UTC.
select cron.schedule('aniversario-cartoes', '5 3 * * *', 'select private.aniversario_gerar_cartoes()');
select cron.schedule('aniversario-cartoes-reforco', '5 9 * * *', 'select private.aniversario_gerar_cartoes()');
select cron.schedule('aniversario-limpar', '40 6 * * *', 'select private.aniversario_limpar()');
