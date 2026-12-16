-- Fatia 7: Instants (visualização única). Foto tirada na hora, enviada aos seguidores mútuos, vista uma vez por
-- destinatário, expira em 24 h. O cliente nunca decide permissão, limite nem "já vi": tudo no banco.
-- As tabelas não têm nenhum acesso direto para o cliente (nem leitura): só funções security definer.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.instant (
  id uuid primary key,
  autor_id uuid not null references public.perfil (id) on delete cascade,
  legenda text check (legenda is null or char_length(legenda) between 1 and 100),
  -- Caminho no Storage gerado pelo servidor: <autor>/<id>.jpg (amarra o arquivo ao autor e ao Instant).
  arquivo_path text not null unique,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '24 hours',
  desfeito_em timestamptz,
  -- Denúncia retém a foto (até 30 dias) só para o admin analisar; fora disso o arquivo some depois de expirar.
  retido_ate timestamptz,
  arquivo_removido_em timestamptz,
  check (arquivo_path = autor_id::text || '/' || id::text || '.jpg')
);
alter table public.instant enable row level security;
revoke all on public.instant from public, anon, authenticated;
create index instant_autor_idx on public.instant (autor_id, criado_em desc);
create index instant_limpeza_idx on public.instant (expira_em) where arquivo_removido_em is null;
create index instant_remocao_idx on public.instant (arquivo_removido_em) where arquivo_removido_em is not null;

create table public.instant_destinatario (
  instant_id uuid not null references public.instant (id) on delete cascade,
  destinatario_id uuid not null references public.perfil (id) on delete cascade,
  visto_em timestamptz,
  -- Código da reação (a interface mostra o emoji). Lista fixa, sem texto livre.
  reacao text check (reacao in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo')),
  reagiu_em timestamptz,
  primary key (instant_id, destinatario_id),
  check ((reacao is null) = (reagiu_em is null)),
  check (reacao is null or visto_em is not null)
);
alter table public.instant_destinatario enable row level security;
revoke all on public.instant_destinatario from public, anon, authenticated;
create index instant_dest_caixa_idx on public.instant_destinatario (destinatario_id, instant_id) where visto_em is null;

-- Notificações: o Instant recebido agrupa por remetente (uma não lida por par); reação é uma notificação por reação.
alter table public.notificacao add column instant_id uuid references public.instant (id) on delete set null;
create index notificacao_instant_idx on public.notificacao (instant_id) where instant_id is not null;
create unique index notificacao_instant_agrupada on public.notificacao (destinatario_id, ator_id)
  where tipo = 'instant' and lida_em is null;

-- ---------------------------------------------------------------------------
-- Auxiliares (private)
-- ---------------------------------------------------------------------------
-- Seguidores mútuos ativos de uma pessoa (A segue B e B segue A).
create function private.mutuos_do(p_uid uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.seguido_id
    from public.seguidor s
    join public.seguidor r on r.seguidor_id = s.seguido_id and r.seguido_id = s.seguidor_id
    join public.perfil p on p.id = s.seguido_id and p.status = 'ativo'
   where s.seguidor_id = p_uid
   order by s.seguido_id;
$$;

-- Destinatário só lê o arquivo nos 60 s seguintes a ter aberto o Instant com sucesso (a abertura é atômica).
create function private.instant_legivel(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo()) and exists (
    select 1 from public.instant i
      join public.instant_destinatario d on d.instant_id = i.id
     where i.arquivo_path = p_name
       and d.destinatario_id = (select auth.uid())
       and d.visto_em > now() - interval '60 seconds'
       and i.desfeito_em is null and i.arquivo_removido_em is null and i.expira_em > now()
  );
$$;

-- Admin (com 2FA) só lê foto de Instant denunciado e ainda retido.
create function private.instant_admin_legivel(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.eh_admin()) and exists (
    select 1 from public.instant i
     where i.arquivo_path = p_name and i.retido_ate > now() and i.arquivo_removido_em is null
  );
$$;

-- O autor só apaga o próprio arquivo quando não atrapalha ninguém: envio que não virou Instant, Instant desfeito
-- ou expirado, e nunca enquanto retido por denúncia (salvo a exclusão da própria conta).
create function private.instant_arquivo_apagavel(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.exclusao_solicitada((select auth.uid())))
      or not exists (
        select 1 from public.instant i
         where i.arquivo_path = p_name
           and (i.retido_ate > now() or (i.desfeito_em is null and i.expira_em > now()))
      );
$$;

revoke all on function private.mutuos_do(uuid), private.instant_legivel(text), private.instant_admin_legivel(text),
  private.instant_arquivo_apagavel(text) from public, anon;
grant execute on function private.instant_legivel(text), private.instant_admin_legivel(text),
  private.instant_arquivo_apagavel(text) to authenticated;
revoke execute on function private.mutuos_do(uuid) from authenticated;

-- ---------------------------------------------------------------------------
-- Enviar e desfazer
-- ---------------------------------------------------------------------------
create function public.enviar_instant(p_id uuid, p_legenda text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_leg text := nullif(btrim(coalesce(p_legenda, '')), '');
  v_path text;
  v_n integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'instant_invalido';
  end if;
  if v_leg is not null and (char_length(v_leg) > 100 or v_leg ~ '[\x01-\x1f\x7f]') then
    raise exception 'texto_invalido';
  end if;
  v_path := v_uid::text || '/' || p_id::text || '.jpg';

  -- Serializa por autor: o teto diário não é furado por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('instant:' || v_uid::text, 0));

  -- Reenvio do mesmo formulário (rede lenta): não repete nada.
  select count(*)::integer into v_n from public.instant_destinatario where instant_id = p_id
    and exists (select 1 from public.instant i where i.id = p_id and i.autor_id = v_uid);
  if v_n > 0 then
    return v_n;
  end if;

  if (select count(*) from public.instant where autor_id = v_uid and criado_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_instants';
  end if;
  if not private.consumir_limite('enviar_instant', 6) then
    raise exception 'limite_acoes';
  end if;
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'instants' and o.name = v_path
       and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 1048576
  ) then
    raise exception 'arquivo_invalido';
  end if;
  if not exists (select 1 from private.mutuos_do(v_uid)) then
    raise exception 'sem_destinatarios';
  end if;

  insert into public.instant (id, autor_id, legenda, arquivo_path) values (p_id, v_uid, v_leg, v_path);
  insert into public.instant_destinatario (instant_id, destinatario_id)
  select p_id, m from private.mutuos_do(v_uid) m limit 200;
  get diagnostics v_n = row_count;

  insert into public.notificacao (destinatario_id, tipo, ator_id, instant_id)
  select d.destinatario_id, 'instant', v_uid, p_id from public.instant_destinatario d where d.instant_id = p_id
  on conflict (destinatario_id, ator_id) where tipo = 'instant' and lida_em is null
  do update set qtd = public.notificacao.qtd + 1, instant_id = excluded.instant_id, criado_em = now();
  return v_n;
end;
$$;

-- Desfazer: só o autor, logo depois de enviar (10 s na tela; 15 s aqui para cobrir a rede) e só se ninguém abriu.
-- Devolve o caminho do arquivo para o servidor apagá-lo pela API do Storage.
create function public.desfazer_instant(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.instant;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v from public.instant where id = p_id and autor_id = v_uid for update;
  if not found or v.desfeito_em is not null or v.criado_em < now() - interval '15 seconds'
     or exists (select 1 from public.instant_destinatario d where d.instant_id = p_id and d.visto_em is not null) then
    raise exception 'instant_indisponivel';
  end if;
  update public.instant set desfeito_em = now() where id = p_id;
  -- Desfaz a notificação agrupada de quem ainda não leu.
  update public.notificacao n set qtd = n.qtd - 1
   where n.tipo = 'instant' and n.ator_id = v_uid and n.lida_em is null and n.qtd > 1
     and n.destinatario_id in (select d.destinatario_id from public.instant_destinatario d where d.instant_id = p_id);
  delete from public.notificacao n
   where n.tipo = 'instant' and n.ator_id = v_uid and n.lida_em is null and n.qtd = 1
     and n.destinatario_id in (select d.destinatario_id from public.instant_destinatario d where d.instant_id = p_id);
  return v.arquivo_path;
end;
$$;

-- ---------------------------------------------------------------------------
-- Receber: caixa, abrir uma vez, reagir
-- ---------------------------------------------------------------------------
-- A caixa nunca mostra a legenda nem o arquivo: só quem enviou e quando.
create function public.instants_recebidos()
returns table (id uuid, autor_usuario text, autor_nome text, criado_em timestamptz, expira_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, a.usuario, a.nome, i.criado_em, i.expira_em
    from public.instant_destinatario d
    join public.instant i on i.id = d.instant_id
    join public.perfil a on a.id = i.autor_id and a.status = 'ativo'
   where d.destinatario_id = (select auth.uid()) and (select private.membro_ativo())
     and d.visto_em is null and i.desfeito_em is null and i.arquivo_removido_em is null and i.expira_em > now()
   order by i.criado_em desc
   limit 50;
$$;

-- Visualização única: o UPDATE condicional é atômico; duas abas abrindo juntas, só uma recebe os dados.
-- Qualquer motivo de recusa (não é destinatário, já viu, expirou, desfeito, autor suspenso) vira o mesmo erro.
create function public.abrir_instant(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_res jsonb;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('abrir_instant', 30) then
    raise exception 'limite_acoes';
  end if;
  update public.instant_destinatario d set visto_em = now()
    from public.instant i, public.perfil a
   where d.instant_id = p_id and d.destinatario_id = v_uid and d.visto_em is null
     and i.id = d.instant_id and a.id = i.autor_id and a.status = 'ativo'
     and i.desfeito_em is null and i.arquivo_removido_em is null and i.expira_em > now()
  returning jsonb_build_object('arquivo_path', i.arquivo_path, 'legenda', i.legenda,
                               'autor_usuario', a.usuario, 'autor_nome', a.nome, 'criado_em', i.criado_em)
  into v_res;
  if v_res is null then
    raise exception 'instant_indisponivel';
  end if;
  return v_res;
end;
$$;

-- Uma reação por pessoa, só depois de abrir, só enquanto o Instant vale. Repetir a mesma é inofensivo.
create function public.reagir_instant(p_id uuid, p_reacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d public.instant_destinatario;
  v_autor uuid;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_reacao is null or p_reacao not in ('coracao', 'riso', 'surpresa', 'triste', 'joia', 'fogo') then
    raise exception 'reacao_invalida';
  end if;
  if not private.consumir_limite('reagir_instant', 30) then
    raise exception 'limite_acoes';
  end if;
  select dd.* into d from public.instant_destinatario dd
    join public.instant i on i.id = dd.instant_id
    join public.perfil a on a.id = i.autor_id and a.status = 'ativo'
   where dd.instant_id = p_id and dd.destinatario_id = v_uid and dd.visto_em is not null
     and i.desfeito_em is null and i.expira_em > now()
   for update of dd;
  if not found then
    raise exception 'instant_indisponivel';
  end if;
  if d.reacao is not null then
    if d.reacao = p_reacao then return; end if;
    raise exception 'ja_reagiu';
  end if;
  update public.instant_destinatario set reacao = p_reacao, reagiu_em = now()
   where instant_id = p_id and destinatario_id = v_uid;
  select autor_id into v_autor from public.instant where id = p_id;
  insert into public.notificacao (destinatario_id, tipo, ator_id, instant_id, texto)
  values (v_autor, 'reacao_instant', v_uid, p_id, p_reacao);
end;
$$;

-- ---------------------------------------------------------------------------
-- Autor: o que enviou nas últimas 24 h e quem abriu
-- ---------------------------------------------------------------------------
create function public.instants_enviados()
returns table (id uuid, legenda text, criado_em timestamptz, expira_em timestamptz,
               destinatarios integer, vistos integer, reacoes integer)
language sql stable security definer set search_path = '' as $$
  select i.id, i.legenda, i.criado_em, i.expira_em,
         (select count(*)::integer from public.instant_destinatario d where d.instant_id = i.id),
         (select count(*)::integer from public.instant_destinatario d where d.instant_id = i.id and d.visto_em is not null),
         (select count(*)::integer from public.instant_destinatario d where d.instant_id = i.id and d.reacao is not null)
    from public.instant i
   where i.autor_id = (select auth.uid()) and (select private.membro_ativo())
     and i.desfeito_em is null and i.expira_em > now()
   order by i.criado_em desc
   limit 20;
$$;

create function public.instant_destinatarios_do_autor(p_id uuid)
returns table (usuario text, nome text, visto_em timestamptz, reacao text)
language sql stable security definer set search_path = '' as $$
  select a.usuario, a.nome, d.visto_em, d.reacao
    from public.instant i
    join public.instant_destinatario d on d.instant_id = i.id
    join public.perfil a on a.id = d.destinatario_id
   where i.id = p_id and i.autor_id = (select auth.uid()) and (select private.membro_ativo())
     and i.desfeito_em is null and i.expira_em > now()
   order by d.visto_em nulls last, a.nome
   limit 200;
$$;

-- ---------------------------------------------------------------------------
-- Moderação: denúncia retém a foto; admin só vê Instant denunciado, com registro
-- ---------------------------------------------------------------------------
create function private.moderar_remover_instant(p_instant uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_autor uuid;
begin
  update public.instant set desfeito_em = coalesce(desfeito_em, now()), retido_ate = now()
   where id = p_instant and desfeito_em is null returning autor_id into v_autor;
  if not found then return false; end if;
  insert into public.notificacao (destinatario_id, tipo, texto)
  values (v_autor, 'moderacao', left('Um Instant seu foi removido pela administração. Motivo: ' || p_motivo, 300));
  perform private.registrar_auditoria(p_admin, 'instant_removido_admin', 'instant', p_instant::text, p_motivo,
                                      jsonb_build_object('autor', v_autor));
  return true;
end;
$$;
revoke all on function private.moderar_remover_instant(uuid, uuid, text) from public, anon, authenticated;

-- O admin pede para ver a foto retida: a leitura é registrada ANTES de qualquer URL assinada ser criada.
create function public.admin_ver_instant_denunciado(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.instant;
begin
  perform private.exigir_admin();
  select * into v from public.instant where id = p_id and retido_ate > now() and arquivo_removido_em is null;
  if not found then raise exception 'instant_indisponivel'; end if;
  perform private.registrar_auditoria(auth.uid(), 'instant_visualizado_admin', 'instant', p_id::text, null,
                                      jsonb_build_object('autor', v.autor_id));
  return jsonb_build_object('arquivo_path', v.arquivo_path, 'legenda', v.legenda);
end;
$$;

-- denunciar: acrescenta o alvo "instant" (só quem já abriu pode denunciar) e retém a foto por 30 dias.
create or replace function public.denunciar(
  p_tipo public.alvo_denuncia, p_alvo uuid, p_motivo public.motivo_denuncia, p_detalhe text default null
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_dono uuid;
  v_det text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_tipo is null or p_alvo is null or p_motivo is null then
    raise exception 'denuncia_invalida';
  end if;
  v_det := nullif(btrim(coalesce(p_detalhe, '')), '');
  if v_det is not null and (char_length(v_det) > 300 or v_det ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') then
    raise exception 'texto_invalido';
  end if;
  if not private.consumir_limite('denunciar', 10, 3600) then
    raise exception 'limite_denuncias';
  end if;

  -- Só dá para denunciar o que a própria pessoa enxerga; o resto responde como "não existe".
  if p_tipo = 'post' then
    select p.autor_id into v_dono from public.post p where p.id = p_alvo and private.post_visivel(p.id);
  elsif p_tipo = 'comentario' then
    select c.autor_id into v_dono
      from public.comentario c
      join public.perfil a on a.id = c.autor_id and a.status = 'ativo'
     where c.id = p_alvo and c.removido_em is null and private.post_visivel(c.post_id);
  elsif p_tipo = 'instant' then
    -- Instant: só destinatário que já abriu, com o arquivo ainda existente (1 h de folga depois de expirar).
    select i.autor_id into v_dono
      from public.instant i
      join public.instant_destinatario d on d.instant_id = i.id and d.destinatario_id = v_uid and d.visto_em is not null
      join public.perfil a on a.id = i.autor_id and a.status = 'ativo'
     where i.id = p_alvo and i.desfeito_em is null and i.arquivo_removido_em is null
       and i.expira_em + interval '1 hour' > now();
  else
    select p.id into v_dono from public.perfil p where p.id = p_alvo and p.status = 'ativo';
  end if;
  if v_dono is null then
    raise exception 'alvo_nao_encontrado';
  end if;
  if v_dono = v_uid then
    raise exception 'denuncia_propria';
  end if;

  insert into public.denuncia (denunciante_id, alvo_tipo, alvo_id, alvo_perfil_id, motivo, detalhe)
  values (v_uid, p_tipo, p_alvo, v_dono, p_motivo, v_det)
  on conflict (denunciante_id, alvo_tipo, alvo_id) where status = 'aberta' and denunciante_id is not null do nothing;

  if p_tipo = 'instant' then
    update public.instant set retido_ate = greatest(coalesce(retido_ate, now()), now() + interval '30 days')
     where id = p_alvo;
  end if;
end;
$$;

create or replace function public.admin_listar_denuncias(
  p_status public.status_denuncia default 'aberta',
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, tipo text, motivo text, detalhe text, status text, criada_em timestamptz, denunciante text,
  alvo_id uuid, alvo_perfil_id uuid, alvo_usuario text, alvo_nome text, alvo_status text, trecho text,
  removido boolean, post_id uuid, abertas integer, resolvida_em timestamptz, resolucao text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return query
  select d.id, d.alvo_tipo::text, d.motivo::text, d.detalhe, d.status::text, d.criada_em, r.usuario,
         d.alvo_id, d.alvo_perfil_id, a.usuario, a.nome, a.status::text,
         case d.alvo_tipo
           when 'post' then (select left(p.texto, 200) from public.post p where p.id = d.alvo_id)
           when 'comentario' then (select left(c.texto, 200) from public.comentario c where c.id = d.alvo_id)
           when 'instant' then (select left(coalesce(i.legenda, '(sem legenda)'), 200) from public.instant i where i.id = d.alvo_id)
           else left(a.bio, 200) end,
         case d.alvo_tipo
           when 'post' then coalesce((select p.removido_em is not null from public.post p where p.id = d.alvo_id), true)
           when 'comentario' then coalesce((select c.removido_em is not null from public.comentario c where c.id = d.alvo_id), true)
           when 'instant' then coalesce((select i.desfeito_em is not null or i.arquivo_removido_em is not null
                                           from public.instant i where i.id = d.alvo_id), true)
           else false end,
         case d.alvo_tipo
           when 'post' then d.alvo_id
           when 'comentario' then (select c.post_id from public.comentario c where c.id = d.alvo_id)
           else null end,
         (select count(*)::integer from public.denuncia x
           where x.alvo_tipo = d.alvo_tipo and x.alvo_id = d.alvo_id and x.status = 'aberta'),
         d.resolvida_em, d.resolucao
    from public.denuncia d
    join public.perfil a on a.id = d.alvo_perfil_id
    left join public.perfil r on r.id = d.denunciante_id
   where d.status = p_status
     and (p_cursor_em is null or (d.criada_em, d.id) < (p_cursor_em, p_cursor_id))
   order by d.criada_em desc, d.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
end;
$$;

create or replace function public.admin_resolver_denuncia(p_id uuid, p_procedente boolean, p_acao text, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_mot text;
  v public.denuncia;
  v_n integer;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  select * into v from public.denuncia where id = p_id and status = 'aberta' for update;
  if not found then raise exception 'denuncia_nao_encontrada'; end if;
  if p_procedente is null or p_acao not in ('nenhuma', 'remover_conteudo', 'suspender_autor')
     or (not p_procedente and p_acao <> 'nenhuma') then
    raise exception 'acao_invalida';
  end if;

  if p_acao = 'remover_conteudo' then
    if v.alvo_tipo = 'post' then
      perform private.moderar_remover_post(v.alvo_id, v_admin, v_mot);
    elsif v.alvo_tipo = 'comentario' then
      perform private.moderar_remover_comentario(v.alvo_id, v_admin, v_mot);
    elsif v.alvo_tipo = 'instant' then
      perform private.moderar_remover_instant(v.alvo_id, v_admin, v_mot);
    else
      raise exception 'acao_invalida';
    end if;
  elsif p_acao = 'suspender_autor' then
    perform private.moderar_suspender(v.alvo_perfil_id, v_admin, v_mot);
  end if;

  update public.denuncia
     set status = case when p_procedente then 'procedente'::public.status_denuncia else 'improcedente'::public.status_denuncia end,
         resolvida_em = now(), resolvida_por = v_admin, resolucao = v_mot
   where alvo_tipo = v.alvo_tipo and alvo_id = v.alvo_id and status = 'aberta';
  get diagnostics v_n = row_count;
  -- Denúncia resolvida encerra a retenção da foto: o arquivo some na próxima limpeza.
  if v.alvo_tipo = 'instant' then
    update public.instant set retido_ate = now() where id = v.alvo_id and retido_ate > now();
  end if;
  perform private.registrar_auditoria(v_admin, 'denuncia_resolvida', 'denuncia', p_id::text, v_mot,
    jsonb_build_object('procedente', p_procedente, 'acao', p_acao, 'denuncias', v_n,
                       'alvo_tipo', v.alvo_tipo, 'alvo_id', v.alvo_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Exclusão de conta: agora há dois baldes (posts e instants)
-- ---------------------------------------------------------------------------
create or replace function private.arquivos_do_membro(p_perfil uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from storage.objects o
   where o.bucket_id in ('posts', 'instants') and (storage.foldername(o.name))[1] = p_perfil::text;
$$;

drop function public.listar_arquivos_membro(uuid);
create function public.listar_arquivos_membro(p_perfil uuid) returns table (balde text, caminho text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.eh_admin() or (p_perfil = auth.uid() and private.membro_ativo() and private.exclusao_solicitada(p_perfil))) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
  select o.bucket_id::text, o.name::text from storage.objects o
   where o.bucket_id in ('posts', 'instants') and (storage.foldername(o.name))[1] = p_perfil::text
   order by o.bucket_id, o.name limit 1000;
end;
$$;

-- ---------------------------------------------------------------------------
-- Limpeza (chamada só pelo job com service_role): arquivos expirados, desfeitos, sem dono ou sem Instant
-- ---------------------------------------------------------------------------
create function public.instants_para_limpar(p_limite integer default 200)
returns table (id uuid, arquivo_path text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.arquivo_path from public.instant i
   where i.arquivo_removido_em is null
     and (i.retido_ate is null or i.retido_ate <= now())
     and (i.expira_em + interval '1 hour' < now() or (i.desfeito_em is not null and i.desfeito_em < now() - interval '1 minute'))
  union all
  -- Arquivo enviado que nunca virou Instant (envio abandonado).
  select null::uuid, o.name from storage.objects o
   where o.bucket_id = 'instants' and o.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.instant i where i.arquivo_path = o.name)
  limit greatest(1, least(coalesce(p_limite, 200), 500));
$$;

create function public.instants_limpos(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update public.instant set arquivo_removido_em = now() where id = any (p_ids) and arquivo_removido_em is null;
  get diagnostics v_n = row_count;
  -- Sem arquivo e fora da janela de denúncia: apaga também as linhas (menos dado guardado).
  delete from public.instant
   where arquivo_removido_em < now() - interval '2 days' and (retido_ate is null or retido_ate <= now());
  return v_n;
end;
$$;
revoke all on function public.instants_para_limpar(integer), public.instants_limpos(uuid[]) from public, anon, authenticated;
grant execute on function public.instants_para_limpar(integer), public.instants_limpos(uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Grants das funções do cliente
-- ---------------------------------------------------------------------------
revoke all on function
  public.enviar_instant(uuid, text), public.desfazer_instant(uuid), public.instants_recebidos(),
  public.abrir_instant(uuid), public.reagir_instant(uuid, text), public.instants_enviados(),
  public.instant_destinatarios_do_autor(uuid), public.admin_ver_instant_denunciado(uuid),
  public.listar_arquivos_membro(uuid)
  from public, anon;
grant execute on function
  public.enviar_instant(uuid, text), public.desfazer_instant(uuid), public.instants_recebidos(),
  public.abrir_instant(uuid), public.reagir_instant(uuid, text), public.instants_enviados(),
  public.instant_destinatarios_do_autor(uuid), public.admin_ver_instant_denunciado(uuid),
  public.listar_arquivos_membro(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado "instants" (só JPEG, até 1 MB)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('instants', 'instants', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- Enviar: membro ativo, só na própria pasta, nome <autor>/<uuid>.jpg, até 30 arquivos por hora.
create policy instants_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'instants'
    and (select private.membro_ativo())
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
    and (select count(*) from storage.objects o
          where o.bucket_id = 'instants' and o.owner_id = (select auth.uid())::text
            and o.created_at > now() - interval '1 hour') < 30
  );
-- Ler: o autor lê o que enviou (necessário para apagar pela API); o destinatário só nos 60 s depois de abrir;
-- o admin só Instant denunciado e retido.
create policy instants_storage_select_autor on storage.objects for select to authenticated
  using (bucket_id = 'instants' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy instants_storage_select_destinatario on storage.objects for select to authenticated
  using (bucket_id = 'instants' and (select private.instant_legivel(name)));
create policy instants_storage_select_admin on storage.objects for select to authenticated
  using (bucket_id = 'instants' and (select private.instant_admin_legivel(name)));
create policy instants_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'instants'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.instant_arquivo_apagavel(name))
  );
create policy instants_storage_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'instants' and (select private.eh_admin()));
