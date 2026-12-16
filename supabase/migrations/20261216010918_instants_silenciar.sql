-- Silenciar remetente (Instants): quem silencia deixa de ver e de ser notificado dos Instants daquela pessoa.
-- O remetente NÃO é avisado: para ele, quem silenciou aparece como "ainda não viu" (a linha de destinatário continua
-- existindo, só marcada como silenciada). Vale para Instants novos e para os pendentes ainda não vistos; Instants já
-- vistos não mudam. Só Instants: posts, seguidores e o resto seguem iguais. Desfazer em Preferências.
-- Aprovado pelo dono em 15/12/2026 (opção "aparece como não visto").
create table public.instant_silenciado (
  quem_id uuid not null references public.perfil (id) on delete cascade,
  silenciado_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (quem_id, silenciado_id),
  check (quem_id <> silenciado_id)
);
alter table public.instant_silenciado enable row level security;
revoke all on public.instant_silenciado from public, anon, authenticated;
create index instant_silenciado_silenciado_idx on public.instant_silenciado (silenciado_id);

alter table public.instant_destinatario add column silenciado boolean not null default false;

create function public.silenciar_instants(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_perfil is null or p_perfil = v_uid or not exists (select 1 from public.perfil where id = p_perfil and status = 'ativo') then
    raise exception 'perfil_invalido';
  end if;
  if not private.consumir_limite('silenciar_instants', 30) then
    raise exception 'limite_acoes';
  end if;
  if (select count(*) from public.instant_silenciado where quem_id = v_uid) >= 200
     and not exists (select 1 from public.instant_silenciado where quem_id = v_uid and silenciado_id = p_perfil) then
    raise exception 'limite_silenciados';
  end if;
  insert into public.instant_silenciado (quem_id, silenciado_id) values (v_uid, p_perfil) on conflict do nothing;
  -- Os pendentes ainda não vistos dessa pessoa também somem da caixa e das notificações.
  update public.instant_destinatario d set silenciado = true
    from public.instant i
   where i.id = d.instant_id and i.autor_id = p_perfil and d.destinatario_id = v_uid and d.visto_em is null;
  delete from public.notificacao
   where destinatario_id = v_uid and ator_id = p_perfil and tipo = 'instant' and lida_em is null;
end;
$$;

create function public.desilenciar_instants(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.consumir_limite('silenciar_instants', 30) then
    raise exception 'limite_acoes';
  end if;
  -- Só vale para os próximos envios: o que já foi marcado como silenciado continua escondido.
  delete from public.instant_silenciado where quem_id = v_uid and silenciado_id = p_perfil;
end;
$$;

create function public.instants_silenciados()
returns table (usuario text, nome text, desde timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.usuario, p.nome, s.criado_em
    from public.instant_silenciado s
    join public.perfil p on p.id = s.silenciado_id and p.status = 'ativo'
   where s.quem_id = (select auth.uid()) and (select private.membro_ativo())
   order by p.nome
   limit 200;
$$;

-- Quem silenciou: saber se o autor já está silenciado (para a tela mostrar "Silenciar" ou "Silenciado").
create function public.instants_silenciado_por_mim(p_usuario text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo()) and exists (
    select 1 from public.instant_silenciado s join public.perfil p on p.id = s.silenciado_id
     where s.quem_id = (select auth.uid()) and p.usuario = p_usuario);
$$;

revoke all on function public.silenciar_instants(uuid), public.desilenciar_instants(uuid), public.instants_silenciados(),
  public.instants_silenciado_por_mim(text) from public, anon;
grant execute on function public.silenciar_instants(uuid), public.desilenciar_instants(uuid), public.instants_silenciados(),
  public.instants_silenciado_por_mim(text) to authenticated;

-- Envio: a lista continua congelada com todos os mútuos; quem silenciou o autor entra marcado como silenciado
-- (sem notificação), então o autor não percebe nada.
create or replace function public.enviar_instant(p_id uuid, p_legenda text default null)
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

  perform pg_advisory_xact_lock(hashtextextended('instant:' || v_uid::text, 0));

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
  insert into public.instant_destinatario (instant_id, destinatario_id, silenciado)
  select p_id, m, exists (select 1 from public.instant_silenciado s where s.quem_id = m and s.silenciado_id = v_uid)
    from private.mutuos_do(v_uid) m limit 200;
  get diagnostics v_n = row_count;

  insert into public.notificacao (destinatario_id, tipo, ator_id, instant_id)
  select d.destinatario_id, 'instant', v_uid, p_id from public.instant_destinatario d
   where d.instant_id = p_id and not d.silenciado
  on conflict (destinatario_id, ator_id) where tipo = 'instant' and lida_em is null
  do update set qtd = public.notificacao.qtd + 1, instant_id = excluded.instant_id, criado_em = now();
  return v_n;
end;
$$;

create or replace function public.instants_recebidos()
returns table (id uuid, autor_usuario text, autor_nome text, criado_em timestamptz, expira_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, a.usuario, a.nome, i.criado_em, i.expira_em
    from public.instant_destinatario d
    join public.instant i on i.id = d.instant_id
    join public.perfil a on a.id = i.autor_id and a.status = 'ativo'
   where d.destinatario_id = (select auth.uid()) and (select private.membro_ativo())
     and d.visto_em is null and not d.silenciado
     and i.desfeito_em is null and i.arquivo_removido_em is null and i.expira_em > now()
   order by i.criado_em desc
   limit 50;
$$;

create or replace function public.abrir_instant(p_id uuid) returns jsonb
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
   where d.instant_id = p_id and d.destinatario_id = v_uid and d.visto_em is null and not d.silenciado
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

create or replace function private.instant_legivel(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo()) and exists (
    select 1 from public.instant i
      join public.instant_destinatario d on d.instant_id = i.id
     where i.arquivo_path = p_name
       and d.destinatario_id = (select auth.uid())
       and not d.silenciado
       and d.visto_em > now() - interval '60 seconds'
       and i.desfeito_em is null and i.arquivo_removido_em is null and i.expira_em > now()
  );
$$;
