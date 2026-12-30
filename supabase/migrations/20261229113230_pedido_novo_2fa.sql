create table public.mfa_pedido (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  atendido_em timestamptz
);
alter table public.mfa_pedido enable row level security;
revoke all on public.mfa_pedido from anon, authenticated;
create unique index mfa_pedido_aberto_idx on public.mfa_pedido (perfil_id) where atendido_em is null;
create index mfa_pedido_criado_idx on public.mfa_pedido (criado_em);

create function public.solicitar_novo_2fa() returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.perfil; v_id uuid;
begin
  if v_uid is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into v from public.perfil where id = v_uid and status = 'ativo' and papel = 'membro' and anonimizado_em is null;
  if not found then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then return 'sem_2fa'; end if;
  if exists (select 1 from public.mfa_pedido where perfil_id = v_uid and atendido_em is null) then return 'ja_aberto'; end if;
  if not private.consumir_limite('solicitar_novo_2fa', 3, 86400) then return 'limite'; end if;
  insert into public.mfa_pedido (perfil_id) values (v_uid)
  on conflict (perfil_id) where atendido_em is null do nothing
  returning id into v_id;
  if v_id is null then return 'ja_aberto'; end if;
  insert into public.notificacao (destinatario_id, tipo, ator_id, texto)
  select a.id, 'moderacao', v_uid, 'Pediu um novo cadastro do 2FA (perdeu o aplicativo). Abra Administração, Membros.'
    from public.perfil a where a.papel = 'admin' and a.status = 'ativo';
  return 'enviado';
end;
$$;

create function public.meu_pedido_novo_2fa() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mfa_pedido where perfil_id = (select auth.uid()) and atendido_em is null);
$$;

create function public.admin_pedidos_2fa() returns table (perfil_id uuid, usuario text, nome text, criado_em timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if not private.mfa_ok_titular() then raise exception 'mfa_necessario' using errcode = '42501'; end if;
  return query
    select m.perfil_id, p.usuario, p.nome, m.criado_em
      from public.mfa_pedido m join public.perfil p on p.id = m.perfil_id
     where m.atendido_em is null and p.status = 'ativo' and p.papel = 'membro'
     order by m.criado_em asc
     limit 50;
end;
$$;

create function public.admin_liberar_novo_2fa(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text; v_n integer;
begin
  perform private.exigir_admin();
  if not private.mfa_ok_titular() then raise exception 'mfa_necessario' using errcode = '42501'; end if;
  v_mot := private.motivo_ok(p_motivo);
  if not private.consumir_limite('admin_liberar_2fa', 20, 3600) then raise exception 'limite_acoes'; end if;
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status <> 'ativo' then raise exception 'estado_invalido'; end if;
  delete from auth.mfa_factors where user_id = p_perfil;
  get diagnostics v_n = row_count;
  delete from auth.sessions where user_id = p_perfil;
  delete from auth.refresh_tokens where user_id = p_perfil::text;
  update public.mfa_pedido set atendido_em = now() where perfil_id = p_perfil and atendido_em is null;
  delete from public.mfa_pedido where atendido_em < now() - interval '7 days';
  perform private.registrar_auditoria(auth.uid(), 'mfa_liberado', 'perfil', p_perfil::text, v_mot,
                                      jsonb_build_object('fatores_removidos', v_n));
end;
$$;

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
    when 'moderacao' then
      if nt.texto like 'Pediu um novo cadastro do 2FA%' then
        v_corpo := v_nome || ' pediu um novo cadastro do 2FA'; v_tag := '2fa:' || nt.ator_id;
      else
        v_corpo := v_nome || ' pediu a liberação da troca de senha'; v_tag := 'senha:' || nt.ator_id;
      end if;
      v_url := '/admin/membros?q=' || v_usuario;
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

  insert into private.limite_uso as l (perfil_id, acao, janela, n)
  values (nt.destinatario_id, 'push_envio', date_trunc('hour', now()), 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning l.n into v_cont;
  if v_cont > 30 then return null; end if;

  return jsonb_build_object('corpo', v_corpo, 'url', v_url, 'tag', v_tag, 'assinaturas', v_subs, 'android', v_android);
end;
$$;

revoke all on function public.solicitar_novo_2fa(), public.meu_pedido_novo_2fa(), public.admin_pedidos_2fa(),
  public.admin_liberar_novo_2fa(uuid, text) from public, anon, authenticated;
grant execute on function public.solicitar_novo_2fa(), public.meu_pedido_novo_2fa(), public.admin_pedidos_2fa(),
  public.admin_liberar_novo_2fa(uuid, text) to authenticated;

create table private.mfa_codigo_recuperacao (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  codigo_hash bytea not null,
  criado_em timestamptz not null default now(),
  usado_em timestamptz,
  unique (perfil_id, codigo_hash)
);
alter table private.mfa_codigo_recuperacao enable row level security;
revoke all on private.mfa_codigo_recuperacao from anon, authenticated;

create table private.mfa_recuperacao_estado (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  erros integer not null default 0,
  bloqueado_ate timestamptz
);
alter table private.mfa_recuperacao_estado enable row level security;
revoke all on private.mfa_recuperacao_estado from anon, authenticated;

create function private.exigir_admin_aal2() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
     or coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'mfa_necessario' using errcode = '42501';
  end if;
end;
$$;

create function private.normalizar_codigo_recuperacao(p text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create function public.admin_gerar_codigos_recuperacao() returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_alfa constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codigos text[] := '{}'; v_bruto text; v_b bytea; i integer; j integer;
begin
  perform private.exigir_admin_aal2();
  if not private.consumir_limite('admin_gerar_codigos_2fa', 5, 3600) then raise exception 'limite_acoes'; end if;
  delete from private.mfa_codigo_recuperacao where perfil_id = v_uid;
  while coalesce(array_length(v_codigos, 1), 0) < 10 loop
    v_b := extensions.gen_random_bytes(10);
    v_bruto := '';
    for j in 0..9 loop
      v_bruto := v_bruto || substr(v_alfa, (get_byte(v_b, j) % 32) + 1, 1);
    end loop;
    insert into private.mfa_codigo_recuperacao (perfil_id, codigo_hash)
    values (v_uid, private.hash_codigo_senha(v_uid, v_bruto))
    on conflict (perfil_id, codigo_hash) do nothing;
    if found then v_codigos := v_codigos || (substr(v_bruto, 1, 5) || '-' || substr(v_bruto, 6, 5)); end if;
  end loop;
  perform private.registrar_auditoria(v_uid, 'mfa_codigos_gerados', 'perfil', v_uid::text, null, jsonb_build_object('quantidade', 10));
  return v_codigos;
end;
$$;

create function public.admin_codigos_recuperacao_restantes() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin_aal2();
  return (select count(*)::integer from private.mfa_codigo_recuperacao where perfil_id = (select auth.uid()) and usado_em is null);
end;
$$;

create function public.admin_usar_codigo_recuperacao(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_norm text; v_est private.mfa_recuperacao_estado; v_id uuid; v_sessao uuid; v_resto integer;
begin
  perform private.exigir_admin();
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then return 'sem_2fa'; end if;
  insert into private.mfa_recuperacao_estado (perfil_id) values (v_uid) on conflict (perfil_id) do nothing;
  select * into v_est from private.mfa_recuperacao_estado where perfil_id = v_uid for update;
  if v_est.bloqueado_ate is not null and v_est.bloqueado_ate > now() then return 'bloqueado'; end if;

  v_norm := private.normalizar_codigo_recuperacao(p_codigo);
  v_id := null;
  if v_norm ~ '^[A-Z2-9]{10}$' then
    update private.mfa_codigo_recuperacao set usado_em = now()
     where id = (select c.id from private.mfa_codigo_recuperacao c
                  where c.perfil_id = v_uid and c.usado_em is null and c.codigo_hash = private.hash_codigo_senha(v_uid, v_norm))
       and usado_em is null
    returning id into v_id;
  end if;

  if v_id is null then
    if v_est.erros + 1 >= 5 then
      update private.mfa_recuperacao_estado set erros = 0, bloqueado_ate = now() + interval '15 minutes' where perfil_id = v_uid;
      perform private.registrar_auditoria(v_uid, 'mfa_recuperacao_bloqueada', 'perfil', v_uid::text, null, jsonb_build_object('minutos', 15));
      return 'bloqueado';
    end if;
    update private.mfa_recuperacao_estado set erros = erros + 1 where perfil_id = v_uid;
    return 'invalido';
  end if;

  update private.mfa_recuperacao_estado set erros = 0, bloqueado_ate = null where perfil_id = v_uid;
  select count(*)::integer into v_resto from private.mfa_codigo_recuperacao where perfil_id = v_uid and usado_em is null;
  delete from private.mfa_codigo_recuperacao where perfil_id = v_uid and usado_em is null;
  delete from auth.mfa_factors where user_id = v_uid;
  begin
    v_sessao := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
  exception when others then v_sessao := null;
  end;
  delete from auth.refresh_tokens where user_id = v_uid::text and (v_sessao is null or session_id is distinct from v_sessao);
  delete from auth.sessions where user_id = v_uid and (v_sessao is null or id <> v_sessao);
  perform private.registrar_auditoria(v_uid, 'mfa_recuperado', 'perfil', v_uid::text, null,
                                      jsonb_build_object('codigos_restantes_invalidados', v_resto));
  return 'ok';
end;
$$;

create function public.admin_remover_autenticador(p_fator uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  perform private.exigir_admin_aal2();
  if not private.consumir_limite('admin_remover_autenticador', 10, 3600) then raise exception 'limite_acoes'; end if;
  perform 1 from auth.mfa_factors where user_id = v_uid and status = 'verified' for update;
  if not exists (select 1 from auth.mfa_factors where id = p_fator and user_id = v_uid) then raise exception 'autenticador_nao_encontrado'; end if;
  if not exists (select 1 from auth.mfa_factors where user_id = v_uid and status = 'verified' and id <> p_fator) then
    raise exception 'ultimo_autenticador';
  end if;
  delete from auth.mfa_factors where id = p_fator and user_id = v_uid;
  perform private.registrar_auditoria(v_uid, 'mfa_autenticador_removido', 'perfil', v_uid::text, null, '{}'::jsonb);
end;
$$;

revoke all on function private.exigir_admin_aal2(), private.normalizar_codigo_recuperacao(text) from public, anon, authenticated;
revoke all on function public.admin_gerar_codigos_recuperacao(), public.admin_codigos_recuperacao_restantes(),
  public.admin_usar_codigo_recuperacao(text), public.admin_remover_autenticador(uuid) from public, anon, authenticated;
grant execute on function public.admin_gerar_codigos_recuperacao(), public.admin_codigos_recuperacao_restantes(),
  public.admin_usar_codigo_recuperacao(text), public.admin_remover_autenticador(uuid) to authenticated;
