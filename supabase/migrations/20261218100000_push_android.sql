-- Push no Android (Firebase Cloud Messaging). Reaproveita o gatilho, o token do Vault, as preferências por tipo e o teto de
-- 30 pushes/hora da web. Nova tabela push_aparelho (RLS ligada, sem política, privilégios revogados: só funções security definer).
-- O envio ao FCM é feito pela Edge Function "enviar-push", com a credencial de servidor do Firebase guardada só nos
-- segredos da função (FCM_SERVICE_ACCOUNT), nunca no banco nem no repositório. O texto do push nunca traz conteúdo.

create table public.push_aparelho (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  token text not null unique check (char_length(token) between 80 and 400 and token ~ '^[A-Za-z0-9_:.-]+$'),
  criado_em timestamptz not null default now(),
  ultimo_envio_em timestamptz,
  falhas integer not null default 0 check (falhas >= 0)
);
alter table public.push_aparelho enable row level security;
revoke all on public.push_aparelho from anon, authenticated;
create index push_aparelho_perfil_idx on public.push_aparelho (perfil_id, criado_em);

-- ---------------------------------------------------------------------------
-- Funções do cliente (authenticated)
-- ---------------------------------------------------------------------------
create function public.push_android_registrar(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('push_android_registrar', 20, 3600) then raise exception 'limite_acoes'; end if;
  if p_token is null then raise exception 'token_invalido'; end if;
  -- No máximo 5 aparelhos por pessoa: ao passar disso, o mais antigo sai.
  if not exists (select 1 from public.push_aparelho where token = p_token and perfil_id = v_uid) then
    delete from public.push_aparelho where id in (
      select id from public.push_aparelho where perfil_id = v_uid order by criado_em desc offset 4);
  end if;
  begin
    -- O mesmo aparelho (token) passa para quem acabou de entrar nele: quem saiu deixa de receber.
    insert into public.push_aparelho (perfil_id, token) values (v_uid, p_token)
    on conflict (token) do update set perfil_id = excluded.perfil_id, falhas = 0, criado_em = now();
  exception when check_violation then
    raise exception 'token_invalido';
  end;
  insert into public.push_preferencia (perfil_id) values (v_uid) on conflict do nothing;
end;
$$;

create function public.push_android_remover(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  delete from public.push_aparelho where token = p_token and perfil_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Envio (service_role, chamado pela Edge Function)
-- ---------------------------------------------------------------------------
-- Igual à da web, mais a lista de aparelhos Android; só devolve null se a pessoa não tem aparelho de nenhum tipo.
create or replace function public.push_preparar(p_notificacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  nt public.notificacao;
  v_nome text; v_usuario text; v_corpo text; v_url text; v_tag text;
  v_quer boolean; v_subs jsonb; v_android jsonb; v_cont integer;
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
           when 'mencao' then coalesce(pp.mencao, true)
           else false end
    into v_quer
    from (select 1) x left join public.push_preferencia pp on pp.perfil_id = nt.destinatario_id;
  if not v_quer then return null; end if;

  case nt.tipo
    when 'seguidor' then v_corpo := v_nome || ' começou a seguir você'; v_url := '/u/' || v_usuario; v_tag := 'seguidor:' || nt.ator_id;
    when 'curtida' then v_corpo := v_nome || ' curtiu o seu post'; v_url := '/post/' || nt.post_id; v_tag := 'curtida:' || nt.post_id;
    when 'comentario' then v_corpo := v_nome || ' comentou no seu post'; v_url := '/post/' || nt.post_id; v_tag := 'comentario:' || nt.post_id;
    when 'mencao' then v_corpo := v_nome || ' marcou você em um post'; v_url := '/post/' || nt.post_id; v_tag := 'mencao:' || nt.post_id;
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

create function public.push_resultado_android(p_ok uuid[], p_falha uuid[], p_gone uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.push_aparelho set ultimo_envio_em = now(), falhas = 0 where id = any (coalesce(p_ok, '{}'));
  update public.push_aparelho set falhas = falhas + 1 where id = any (coalesce(p_falha, '{}'));
  delete from public.push_aparelho where id = any (coalesce(p_gone, '{}')) or falhas >= 5;
end;
$$;

-- Gatilho: dispara se a pessoa tem aparelho da web ou do Android; nunca atrapalha a criação da notificação.
create or replace function private.notificacao_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if new.tipo not in ('seguidor', 'curtida', 'comentario', 'instant', 'reacao_instant', 'mencao') then return new; end if;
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
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.push_android_registrar(text), public.push_android_remover(text), public.push_resultado_android(uuid[], uuid[], uuid[])
  from public, anon, authenticated;
grant execute on function public.push_android_registrar(text), public.push_android_remover(text) to authenticated;
grant execute on function public.push_resultado_android(uuid[], uuid[], uuid[]) to service_role;
