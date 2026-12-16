-- Fatia 9: push na web (PWA). Tabelas push_assinatura e push_preferencia (RLS ligada, sem política, privilégios revogados:
-- só funções security definer). O disparo sai de um gatilho em notificacao -> pg_net -> Edge Function "enviar-push",
-- autenticada por um token gerado AQUI (Vault). As chaves VAPID são geradas pela própria função e ficam só no Vault.
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_token', 'Token da Edge Function enviar-push');
  end if;
end $$;

create function public.verificar_token_push(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_token is not null and exists (
    select 1 from vault.decrypted_secrets s where s.name = 'push_token' and s.decrypted_secret = p_token), false);
$$;

-- Chaves VAPID: geradas pela Edge Function na primeira chamada e gravadas no Vault. A privada só sai daqui para service_role.
create function public.vapid_obter() returns table (publica text, privada text, assunto text)
language sql stable security definer set search_path = '' as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_publica'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_privada'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_assunto');
$$;

create function public.vapid_gravar(p_publica text, p_privada text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_publica !~ '^[A-Za-z0-9_-]{86,88}$' or p_privada !~ '^[A-Za-z0-9_-]{42,44}$' then
    raise exception 'chave_invalida';
  end if;
  -- Nunca sobrescreve: trocar a chave invalidaria todas as assinaturas.
  if exists (select 1 from vault.secrets where name = 'vapid_publica') then
    return false;
  end if;
  perform vault.create_secret(p_privada, 'vapid_privada', 'Chave privada VAPID (push)');
  perform vault.create_secret(p_publica, 'vapid_publica', 'Chave pública VAPID (push)');
  return true;
end;
$$;

-- Pede à Edge Function que gere as chaves (idempotente). Sem a URL no Vault (push_enviar_url), não faz nada.
create function private.garantir_vapid() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if exists (select 1 from vault.secrets where name = 'vapid_publica') then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_enviar_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token';
  if v_url is null or v_token is null then return; end if;
  perform net.http_post(url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token),
    body := '{"acao":"gerar"}'::jsonb, timeout_milliseconds := 15000);
end;
$$;
revoke all on function private.garantir_vapid() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.push_assinatura (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  endpoint text not null unique check (
    char_length(endpoint) between 40 and 600
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[A-Za-z0-9._~:/?#@!$&''()*+,;=%\[\]-]*$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  agente text check (agente is null or char_length(agente) <= 120),
  criado_em timestamptz not null default now(),
  ultimo_envio_em timestamptz,
  falhas integer not null default 0 check (falhas >= 0)
);
alter table public.push_assinatura enable row level security;
revoke all on public.push_assinatura from anon, authenticated;
create index push_assinatura_perfil_idx on public.push_assinatura (perfil_id, criado_em);

create table public.push_preferencia (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  seguidor boolean not null default true,
  curtida boolean not null default true,
  comentario boolean not null default true,
  instant boolean not null default true
);
alter table public.push_preferencia enable row level security;
revoke all on public.push_preferencia from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções do cliente (authenticated)
-- ---------------------------------------------------------------------------
create function public.push_chave_publica() returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select decrypted_secret into v from vault.decrypted_secrets where name = 'vapid_publica';
  if v is null and private.consumir_limite('vapid_gerar', 3) then
    perform private.garantir_vapid();
  end if;
  return v;
end;
$$;

create function public.push_registrar(p_endpoint text, p_p256dh text, p_auth text, p_agente text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('push_registrar', 20, 3600) then raise exception 'limite_acoes'; end if;
  if p_endpoint is null or p_p256dh is null or p_auth is null then raise exception 'assinatura_invalida'; end if;
  -- No máximo 5 aparelhos por pessoa: ao passar disso, o mais antigo sai.
  if not exists (select 1 from public.push_assinatura where endpoint = p_endpoint and perfil_id = v_uid) then
    delete from public.push_assinatura where id in (
      select id from public.push_assinatura where perfil_id = v_uid order by criado_em desc offset 4);
  end if;
  begin
    -- O mesmo aparelho (endpoint) passa para quem acabou de entrar nele: quem saiu deixa de receber.
    insert into public.push_assinatura (perfil_id, endpoint, p256dh, auth, agente)
    values (v_uid, p_endpoint, p_p256dh, p_auth, left(regexp_replace(coalesce(p_agente, ''), '[[:cntrl:]]', '', 'g'), 120))
    on conflict (endpoint) do update
      set perfil_id = excluded.perfil_id, p256dh = excluded.p256dh, auth = excluded.auth, agente = excluded.agente,
          falhas = 0, criado_em = now();
  exception when check_violation then
    raise exception 'assinatura_invalida';
  end;
  insert into public.push_preferencia (perfil_id) values (v_uid) on conflict do nothing;
end;
$$;

create function public.push_remover(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  delete from public.push_assinatura where endpoint = p_endpoint and perfil_id = auth.uid();
end;
$$;

create function public.push_estado(p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); r public.push_preferencia;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into r from public.push_preferencia where perfil_id = v_uid;
  return jsonb_build_object(
    'neste_aparelho', p_endpoint is not null and exists (select 1 from public.push_assinatura where endpoint = p_endpoint and perfil_id = v_uid),
    'aparelhos', (select count(*) from public.push_assinatura where perfil_id = v_uid),
    'seguidor', coalesce(r.seguidor, true), 'curtida', coalesce(r.curtida, true),
    'comentario', coalesce(r.comentario, true), 'instant', coalesce(r.instant, true));
end;
$$;

create function public.push_definir_preferencias(p_seguidor boolean, p_curtida boolean, p_comentario boolean, p_instant boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_seguidor is null or p_curtida is null or p_comentario is null or p_instant is null then raise exception 'preferencia_invalida'; end if;
  if not private.consumir_limite('push_preferencias', 30) then raise exception 'limite_acoes'; end if;
  insert into public.push_preferencia (perfil_id, seguidor, curtida, comentario, instant)
  values (auth.uid(), p_seguidor, p_curtida, p_comentario, p_instant)
  on conflict (perfil_id) do update
    set seguidor = excluded.seguidor, curtida = excluded.curtida, comentario = excluded.comentario, instant = excluded.instant;
end;
$$;

-- ---------------------------------------------------------------------------
-- Envio (service_role, chamado pela Edge Function)
-- ---------------------------------------------------------------------------
-- Decide se e o que enviar. Nunca devolve conteúdo de post, comentário ou foto: só o nome de quem agiu e um caminho interno.
create function public.push_preparar(p_notificacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  nt public.notificacao;
  v_nome text; v_usuario text; v_corpo text; v_url text; v_tag text;
  v_quer boolean; v_subs jsonb; v_cont integer;
begin
  select * into nt from public.notificacao where id = p_notificacao;
  if not found or nt.lida_em is not null or nt.criado_em < now() - interval '10 minutes' or nt.ator_id is null then
    return null;
  end if;
  if not exists (select 1 from public.perfil p where p.id = nt.destinatario_id and p.status = 'ativo') then return null; end if;
  select left(regexp_replace(p.nome, '[[:cntrl:]]', '', 'g'), 60), p.usuario into v_nome, v_usuario
    from public.perfil p where p.id = nt.ator_id and p.status = 'ativo';
  if v_nome is null then return null; end if;

  select case nt.tipo
           when 'seguidor' then coalesce(pp.seguidor, true)
           when 'curtida' then coalesce(pp.curtida, true)
           when 'comentario' then coalesce(pp.comentario, true)
           when 'instant' then coalesce(pp.instant, true)
           when 'reacao_instant' then coalesce(pp.instant, true)
           else false end
    into v_quer
    from (select 1) x left join public.push_preferencia pp on pp.perfil_id = nt.destinatario_id;
  if not v_quer then return null; end if;

  case nt.tipo
    when 'seguidor' then v_corpo := v_nome || ' começou a seguir você'; v_url := '/u/' || v_usuario; v_tag := 'seguidor:' || nt.ator_id;
    when 'curtida' then v_corpo := v_nome || ' curtiu o seu post'; v_url := '/post/' || nt.post_id; v_tag := 'curtida:' || nt.post_id;
    when 'comentario' then v_corpo := v_nome || ' comentou no seu post'; v_url := '/post/' || nt.post_id; v_tag := 'comentario:' || nt.post_id;
    when 'instant' then v_corpo := v_nome || ' enviou um Instant'; v_url := '/instants'; v_tag := 'instant:' || nt.ator_id;
    else v_corpo := v_nome || ' reagiu ao seu Instant'; v_url := '/instants'; v_tag := 'reacao:' || nt.ator_id;
  end case;
  if (nt.tipo in ('curtida', 'comentario') and nt.post_id is null) then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_subs from public.push_assinatura s where s.perfil_id = nt.destinatario_id;
  if v_subs = '[]'::jsonb then return null; end if;

  -- Teto de 30 pushes por hora por pessoa (a notificação dentro do app continua existindo).
  insert into private.limite_uso as l (perfil_id, acao, janela, n)
  values (nt.destinatario_id, 'push_envio', date_trunc('hour', now()), 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning l.n into v_cont;
  if v_cont > 30 then return null; end if;

  return jsonb_build_object('corpo', v_corpo, 'url', v_url, 'tag', v_tag, 'assinaturas', v_subs);
end;
$$;

-- Resultado do envio: sucesso zera as falhas; 404/410 (aparelho desinscrito) apaga; outra falha conta e apaga na 5ª.
create function public.push_resultado(p_ok uuid[], p_falha uuid[], p_gone uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.push_assinatura set ultimo_envio_em = now(), falhas = 0 where id = any (coalesce(p_ok, '{}'));
  update public.push_assinatura set falhas = falhas + 1 where id = any (coalesce(p_falha, '{}'));
  delete from public.push_assinatura where id = any (coalesce(p_gone, '{}')) or falhas >= 5;
end;
$$;

-- Gatilho: nunca atrapalha a criação da notificação (qualquer erro é engolido).
create function private.notificacao_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if new.tipo not in ('seguidor', 'curtida', 'comentario', 'instant', 'reacao_instant') then return new; end if;
  if not exists (select 1 from public.push_assinatura where perfil_id = new.destinatario_id) then return new; end if;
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
revoke all on function private.notificacao_push() from public, anon, authenticated;
create trigger notificacao_push after insert on public.notificacao
  for each row execute function private.notificacao_push();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.verificar_token_push(text), public.vapid_obter(), public.vapid_gravar(text, text),
  public.push_preparar(uuid), public.push_resultado(uuid[], uuid[], uuid[]),
  public.push_chave_publica(), public.push_registrar(text, text, text, text), public.push_remover(text),
  public.push_estado(text), public.push_definir_preferencias(boolean, boolean, boolean, boolean)
  from public, anon, authenticated;
grant execute on function
  public.verificar_token_push(text), public.vapid_obter(), public.vapid_gravar(text, text),
  public.push_preparar(uuid), public.push_resultado(uuid[], uuid[], uuid[])
  to service_role;
grant execute on function
  public.push_chave_publica(), public.push_registrar(text, text, text, text), public.push_remover(text),
  public.push_estado(text), public.push_definir_preferencias(boolean, boolean, boolean, boolean)
  to authenticated;
