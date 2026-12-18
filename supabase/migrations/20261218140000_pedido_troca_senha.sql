-- Ticket 47: o membro pede a liberação da troca de senha e o admin é avisado (sino, push e fila em /admin/membros).
-- Sem e-mail e sem revelar quem existe: a resposta é sempre a mesma. Tabela fechada (RLS sem política, sem grants).
-- Limites no banco: 1 pedido aberto por pessoa, 10 pedidos por hora por origem e 40 por hora no total (o excedente
-- é ignorado em silêncio, para não virar canal de enumeração nem de spam ao admin).

create table public.senha_pedido (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  atendido_em timestamptz,
  origem text
);
alter table public.senha_pedido enable row level security;
revoke all on public.senha_pedido from anon, authenticated;
create unique index senha_pedido_aberto_idx on public.senha_pedido (perfil_id) where atendido_em is null;
create index senha_pedido_criado_idx on public.senha_pedido (criado_em);
create index senha_pedido_origem_idx on public.senha_pedido (origem, criado_em) where origem is not null;

-- Anônimo: pede a liberação pelo @usuário. Sempre devolve o mesmo (nada de "usuário não existe").
create function public.solicitar_troca_senha(p_usuario text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_origem text; v_id uuid;
begin
  if p_usuario is null or p_usuario !~ '^[a-z0-9_.]{3,30}$' then return; end if;
  -- Origem: cabeçalho que o provedor de borda preenche; sem ele, o limite por origem não se aplica (vale o total).
  begin
    v_origem := left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', ''), 64);
  exception when others then v_origem := null;
  end;
  if v_origem = '' then v_origem := null; end if;
  if (select count(*) from public.senha_pedido where criado_em > now() - interval '1 hour') >= 40 then return; end if;
  if v_origem is not null
     and (select count(*) from public.senha_pedido where origem = v_origem and criado_em > now() - interval '1 hour') >= 10 then return; end if;

  select * into v from public.perfil where usuario = p_usuario and status = 'ativo' and papel = 'membro';
  if not found then return; end if;
  -- Já existe pedido aberto: não duplica nem avisa de novo.
  insert into public.senha_pedido (perfil_id, origem) values (v.id, v_origem)
  on conflict (perfil_id) where atendido_em is null do nothing
  returning id into v_id;
  if v_id is null then return; end if;
  insert into public.notificacao (destinatario_id, tipo, ator_id, texto)
  select a.id, 'moderacao', v.id, 'Pediu a liberação da troca de senha. Abra Administração, Membros.'
    from public.perfil a where a.papel = 'admin' and a.status = 'ativo';
end;
$$;

-- Admin (2FA): fila de pedidos em aberto, do mais antigo ao mais novo.
create function public.admin_pedidos_senha() returns table (perfil_id uuid, usuario text, nome text, criado_em timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return query
    select s.perfil_id, p.usuario, p.nome, s.criado_em
      from public.senha_pedido s join public.perfil p on p.id = s.perfil_id
     where s.atendido_em is null and p.status = 'ativo' and p.papel = 'membro'
     order by s.criado_em asc
     limit 50;
end;
$$;

-- Liberar o código atende o pedido aberto da pessoa (o resto da função é igual ao ticket 46).
create or replace function public.admin_liberar_troca_senha(p_perfil uuid, p_motivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text; v_codigo text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  if not private.consumir_limite('admin_liberar_senha', 20, 3600) then raise exception 'limite_acoes'; end if;
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status <> 'ativo' then raise exception 'estado_invalido'; end if;
  delete from public.senha_codigo where perfil_id = p_perfil and (usado_em is null or criado_em < now() - interval '7 days');
  v_codigo := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.senha_codigo (perfil_id, codigo_hash, criado_por)
  values (p_perfil, private.hash_codigo_senha(p_perfil, v_codigo), auth.uid());
  update public.senha_pedido set atendido_em = now() where perfil_id = p_perfil and atendido_em is null;
  delete from public.senha_pedido where atendido_em < now() - interval '7 days';
  perform private.registrar_auditoria(auth.uid(), 'troca_senha_liberada', 'perfil', p_perfil::text, v_mot,
                                      jsonb_build_object('validade_min', 30));
  return v_codigo;
end;
$$;

-- Push do aviso ao admin: 'moderacao' com autor (o membro que pediu) vira push só para admin. A moderação enviada ao
-- autor de conteúdo removido não tem autor e continua sem push.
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
  -- 'moderacao' só chega aqui com autor (pedido de troca de senha para o admin); push_preparar confere de novo.
  if new.tipo not in ('seguidor', 'curtida', 'comentario', 'instant', 'reacao_instant', 'mencao', 'moderacao') then return new; end if;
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
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.solicitar_troca_senha(text), public.admin_pedidos_senha() from public, anon, authenticated;
grant execute on function public.solicitar_troca_senha(text) to anon, authenticated;
grant execute on function public.admin_pedidos_senha() to authenticated;
