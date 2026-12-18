-- Ticket 48d: push das mensagens diretas. As mensagens NÃO entram em `notificacao` (têm contador próprio); o aviso sai direto da
-- inserção em `mensagem`, pelo mesmo caminho do push existente (pg_net -> Edge Function "enviar-push", mesmo token do Vault,
-- mesmo teto de 30 pushes/hora por pessoa). O texto do push nunca traz o conteúdo da mensagem: só "Fulano enviou uma mensagem".

alter table public.push_preferencia add column mensagem boolean not null default true;

-- ---------------------------------------------------------------------------
-- Preferência "Mensagens" (mesmo desenho da de menções)
-- ---------------------------------------------------------------------------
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
    'mensagem', coalesce(r.mensagem, true));
end;
$$;

-- A versão de 5 parâmetros continua existindo (compatível com a web antiga durante a publicação); ela não mexe em `mensagem`.
create function public.push_definir_preferencias(
  p_seguidor boolean, p_curtida boolean, p_comentario boolean, p_instant boolean, p_mencao boolean, p_mensagem boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_seguidor is null or p_curtida is null or p_comentario is null or p_instant is null or p_mencao is null or p_mensagem is null then
    raise exception 'preferencia_invalida';
  end if;
  if not private.consumir_limite('push_preferencias', 30) then raise exception 'limite_acoes'; end if;
  insert into public.push_preferencia (perfil_id, seguidor, curtida, comentario, instant, mencao, mensagem)
  values (auth.uid(), p_seguidor, p_curtida, p_comentario, p_instant, p_mencao, p_mensagem)
  on conflict (perfil_id) do update
    set seguidor = excluded.seguidor, curtida = excluded.curtida, comentario = excluded.comentario, instant = excluded.instant,
        mencao = excluded.mencao, mensagem = excluded.mensagem;
end;
$$;

-- ---------------------------------------------------------------------------
-- Preparo do envio (service_role, chamado pela Edge Function)
-- ---------------------------------------------------------------------------
create function public.push_preparar_mensagem(p_mensagem bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m public.mensagem;
  v_dest uuid; v_nome text; v_quer boolean; v_subs jsonb; v_android jsonb; v_cont integer;
begin
  select * into m from public.mensagem where id = p_mensagem;
  if not found or m.removida_em is not null or m.autor_id is null or m.criada_em < now() - interval '10 minutes' then return null; end if;

  -- Só conversa direta: o destinatário é a outra pessoa, ativa, sem silenciar, podendo receber, e ainda mútua (nunca bloqueada).
  select p.perfil_id into v_dest
    from public.conversa c
    join public.conversa_participante p on p.conversa_id = c.id and p.perfil_id <> m.autor_id
   where c.id = m.conversa_id and c.tipo = 'direta' and p.saiu_em is null and not p.silenciada and p.pode_enviar;
  if v_dest is null then return null; end if;
  if not exists (select 1 from public.perfil x where x.id = v_dest and x.status = 'ativo') then return null; end if;
  if not private.sao_mutuos(m.autor_id, v_dest) then return null; end if;

  select left(regexp_replace(p.nome, '[[:cntrl:]]', '', 'g'), 60) into v_nome
    from public.perfil p where p.id = m.autor_id and p.status = 'ativo';
  if v_nome is null then return null; end if;

  select coalesce(pp.mensagem, true) into v_quer
    from (select 1) x left join public.push_preferencia pp on pp.perfil_id = v_dest;
  if not v_quer then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_subs from public.push_assinatura s where s.perfil_id = v_dest;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'token', a.token)), '[]'::jsonb)
    into v_android from public.push_aparelho a where a.perfil_id = v_dest;
  if v_subs = '[]'::jsonb and v_android = '[]'::jsonb then return null; end if;

  -- Mesmo teto de 30 pushes por hora por pessoa (a mensagem continua na caixa de entrada).
  insert into private.limite_uso as l (perfil_id, acao, janela, n)
  values (v_dest, 'push_envio', date_trunc('hour', now()), 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning l.n into v_cont;
  if v_cont > 30 then return null; end if;

  -- A tag é da conversa: um aviso novo substitui o anterior da mesma conversa no aparelho.
  return jsonb_build_object(
    'corpo', v_nome || ' enviou uma mensagem', 'url', '/mensagens/' || m.conversa_id, 'tag', 'mensagem:' || m.conversa_id,
    'assinaturas', v_subs, 'android', v_android);
end;
$$;

-- ---------------------------------------------------------------------------
-- Gatilho: nunca atrapalha o envio da mensagem
-- ---------------------------------------------------------------------------
create function private.mensagem_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text; v_dest uuid;
begin
  select p.perfil_id into v_dest from public.conversa_participante p
   where p.conversa_id = new.conversa_id and p.perfil_id <> new.autor_id and p.saiu_em is null and not p.silenciada limit 1;
  if v_dest is null then return new; end if;
  if not exists (select 1 from public.push_assinatura where perfil_id = v_dest)
     and not exists (select 1 from public.push_aparelho where perfil_id = v_dest) then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_enviar_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token';
  if v_url is null or v_token is null then return new; end if;
  perform net.http_post(url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token),
    body := jsonb_build_object('mensagem', new.id), timeout_milliseconds := 10000);
  return new;
exception when others then
  return new;
end;
$$;

create trigger mensagem_push after insert on public.mensagem
  for each row execute function private.mensagem_push();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;
revoke all on function public.push_preparar_mensagem(bigint) from public, anon, authenticated;
grant execute on function public.push_preparar_mensagem(bigint) to service_role;
revoke all on function private.mensagem_push() from public, anon, authenticated;
