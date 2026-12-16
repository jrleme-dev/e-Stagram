-- Fatia 5: governança. Denúncias, moderação pelo admin, suspensão/desativação/anonimização/exclusão de membros,
-- exclusão total pelo próprio titular, tudo em log_auditoria. O cliente nunca decide permissão: só o admin com 2FA
-- concluída (aal2) executa as funções admin_*; o titular só mexe na própria conta.

-- ---------------------------------------------------------------------------
-- Perfil: marcas de anonimização e de exclusão solicitada
-- ---------------------------------------------------------------------------
alter table public.perfil
  add column anonimizado_em timestamptz,
  add column exclusao_solicitada_em timestamptz;

-- ---------------------------------------------------------------------------
-- Denúncia
-- ---------------------------------------------------------------------------
create type public.alvo_denuncia as enum ('post', 'comentario', 'perfil');
create type public.motivo_denuncia as enum ('spam', 'assedio', 'conteudo_improprio', 'dados_pessoais', 'outro');
create type public.status_denuncia as enum ('aberta', 'procedente', 'improcedente');

create table public.denuncia (
  id uuid primary key default gen_random_uuid(),
  -- Se o denunciante sair, a denúncia fica (prova para o admin), sem vínculo com ele.
  denunciante_id uuid references public.perfil (id) on delete set null,
  alvo_tipo public.alvo_denuncia not null,
  alvo_id uuid not null,
  -- Dono do conteúdo (ou o próprio perfil denunciado). Se a pessoa for apagada, as denúncias sobre ela vão junto.
  alvo_perfil_id uuid not null references public.perfil (id) on delete cascade,
  motivo public.motivo_denuncia not null,
  detalhe text check (detalhe is null or char_length(detalhe) between 1 and 300),
  status public.status_denuncia not null default 'aberta',
  criada_em timestamptz not null default now(),
  resolvida_em timestamptz,
  resolvida_por uuid references public.perfil (id) on delete set null,
  resolucao text check (resolucao is null or char_length(resolucao) between 3 and 300)
);
alter table public.denuncia enable row level security;
create unique index denuncia_aberta_unica on public.denuncia (denunciante_id, alvo_tipo, alvo_id)
  where status = 'aberta' and denunciante_id is not null;
create index denuncia_fila_idx on public.denuncia (status, criada_em desc, id desc);
create index denuncia_alvo_idx on public.denuncia (alvo_tipo, alvo_id);
create index denuncia_alvo_perfil_idx on public.denuncia (alvo_perfil_id);
create index denuncia_denunciante_idx on public.denuncia (denunciante_id) where denunciante_id is not null;
create index denuncia_resolvida_por_idx on public.denuncia (resolvida_por) where resolvida_por is not null;

-- ---------------------------------------------------------------------------
-- Auxiliares privados
-- ---------------------------------------------------------------------------
create function private.exigir_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

-- Motivo obrigatório (3 a 300 caracteres, sem caracteres de controle) em toda ação de moderação.
create function private.motivo_ok(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(coalesce(p, ''));
begin
  if char_length(v) < 3 or char_length(v) > 300 or v ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'motivo_invalido';
  end if;
  return v;
end;
$$;

-- Bloqueia login e derruba as sessões abertas (o token de acesso ainda vale até expirar, mas exigirMembro
-- e a RLS conferem o status no banco a cada requisição).
create function private.encerrar_acesso(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users set banned_until = now() + interval '100 years' where id = p_perfil;
  delete from auth.sessions where user_id = p_perfil;
  delete from auth.refresh_tokens where user_id = p_perfil::text;
end;
$$;

create function private.liberar_acesso(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users set banned_until = null where id = p_perfil;
end;
$$;

create function private.arquivos_do_membro(p_perfil uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from storage.objects o
   where o.bucket_id = 'posts' and (storage.foldername(o.name))[1] = p_perfil::text;
$$;

create function private.exclusao_solicitada(p_perfil uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfil p where p.id = p_perfil and p.exclusao_solicitada_em is not null);
$$;

-- Quem tem segundo fator cadastrado só mexe na própria conta com a sessão em aal2.
create function private.mfa_ok_titular() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
         or coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

-- Remoção de post/comentário pelo admin. Devolve false se já estava removido (idempotente).
create function private.moderar_remover_post(p_post uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_autor uuid;
begin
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

create function private.moderar_remover_comentario(p_comentario uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_autor uuid; v_post uuid;
begin
  update public.comentario set removido_em = now(), removido_por = p_admin
   where id = p_comentario and removido_em is null returning autor_id, post_id into v_autor, v_post;
  if not found then return false; end if;
  insert into public.notificacao (destinatario_id, tipo, texto)
  values (v_autor, 'moderacao', left('Um comentário seu foi removido pela administração. Motivo: ' || p_motivo, 300));
  perform private.registrar_auditoria(p_admin, 'comentario_removido_admin', 'comentario', p_comentario::text, p_motivo,
                                      jsonb_build_object('autor', v_autor, 'post', v_post));
  return true;
end;
$$;

-- Carrega o membro-alvo de uma ação administrativa: tem de existir, ser "membro" (nunca admin) e não ser o próprio admin.
create function private.alvo_admin(p_perfil uuid, p_admin uuid) returns public.perfil
language plpgsql security definer set search_path = '' as $$
declare v public.perfil;
begin
  select * into v from public.perfil where id = p_perfil for update;
  if not found then raise exception 'perfil_nao_encontrado'; end if;
  if v.papel <> 'membro' or v.id = p_admin then raise exception 'acao_nao_permitida'; end if;
  return v;
end;
$$;

create function private.moderar_suspender(p_perfil uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v public.perfil;
begin
  v := private.alvo_admin(p_perfil, p_admin);
  if v.status <> 'ativo' then return false; end if;
  update public.perfil set status = 'suspenso' where id = p_perfil;
  perform private.encerrar_acesso(p_perfil);
  perform private.registrar_auditoria(p_admin, 'membro_suspenso', 'perfil', p_perfil::text, p_motivo);
  return true;
end;
$$;

revoke all on function private.exigir_admin(), private.motivo_ok(text), private.encerrar_acesso(uuid),
  private.liberar_acesso(uuid), private.arquivos_do_membro(uuid), private.exclusao_solicitada(uuid),
  private.mfa_ok_titular(), private.moderar_remover_post(uuid, uuid, text),
  private.moderar_remover_comentario(uuid, uuid, text), private.alvo_admin(uuid, uuid),
  private.moderar_suspender(uuid, uuid, text)
  from public, anon, authenticated;
-- As políticas do Storage chamam esta, como o usuário autenticado.
grant execute on function private.exclusao_solicitada(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Denunciar (qualquer membro ativo)
-- ---------------------------------------------------------------------------
create function public.denunciar(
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
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: fila de denúncias, resolução e remoções
-- ---------------------------------------------------------------------------
create function public.admin_listar_denuncias(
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
           else left(a.bio, 200) end,
         case d.alvo_tipo
           when 'post' then coalesce((select p.removido_em is not null from public.post p where p.id = d.alvo_id), true)
           when 'comentario' then coalesce((select c.removido_em is not null from public.comentario c where c.id = d.alvo_id), true)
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

-- Resolve a denúncia e todas as outras abertas contra o mesmo alvo, com a mesma decisão.
create function public.admin_resolver_denuncia(p_id uuid, p_procedente boolean, p_acao text, p_motivo text)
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
  perform private.registrar_auditoria(v_admin, 'denuncia_resolvida', 'denuncia', p_id::text, v_mot,
    jsonb_build_object('procedente', p_procedente, 'acao', p_acao, 'denuncias', v_n,
                       'alvo_tipo', v.alvo_tipo, 'alvo_id', v.alvo_id));
end;
$$;

create function public.admin_remover_post(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if not private.moderar_remover_post(p_id, auth.uid(), private.motivo_ok(p_motivo)) then
    raise exception 'post_nao_encontrado';
  end if;
end;
$$;

create function public.admin_remover_comentario(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if not private.moderar_remover_comentario(p_id, auth.uid(), private.motivo_ok(p_motivo)) then
    raise exception 'comentario_nao_encontrado';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: membros
-- ---------------------------------------------------------------------------
create function public.admin_listar_membros(
  p_q text default null, p_cursor_nome text default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, usuario text, nome text, email text, papel text, status text, anonimizado boolean,
  criado_em timestamptz, nome_ordem text, posts integer, denuncias_abertas integer
)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := replace(replace(replace(left(btrim(coalesce(p_q, '')), 40), '\', '\\'), '%', '\%'), '_', '\_');
begin
  perform private.exigir_admin();
  return query
  select p.id, p.usuario, p.nome, u.email::text, p.papel::text, p.status::text, p.anonimizado_em is not null,
         p.criado_em, lower(p.nome),
         (select count(*)::integer from public.post x where x.autor_id = p.id and x.removido_em is null),
         (select count(*)::integer from public.denuncia d where d.alvo_perfil_id = p.id and d.status = 'aberta')
    from public.perfil p
    join auth.users u on u.id = p.id
   where (v_q = '' or p.nome ilike '%' || v_q || '%' or p.usuario ilike '%' || v_q || '%' or u.email ilike '%' || v_q || '%')
     and (p_cursor_nome is null or (lower(p.nome), p.id) > (p_cursor_nome, p_cursor_id))
   order by lower(p.nome), p.id
   limit greatest(1, least(coalesce(p_limite, 20), 50));
end;
$$;

create function public.admin_suspender(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if not private.moderar_suspender(p_perfil, auth.uid(), private.motivo_ok(p_motivo)) then
    raise exception 'estado_invalido';
  end if;
end;
$$;

-- Desativação = saída do grupo (offboarding): bloqueia login, derruba sessões, conteúdo fica oculto.
create function public.admin_desativar(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status = 'desativado' then raise exception 'estado_invalido'; end if;
  update public.perfil set status = 'desativado' where id = p_perfil;
  perform private.encerrar_acesso(p_perfil);
  perform private.registrar_auditoria(auth.uid(), 'membro_desativado', 'perfil', p_perfil::text, v_mot,
                                      jsonb_build_object('estado_anterior', v.status));
end;
$$;

create function public.admin_reativar(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.anonimizado_em is not null then raise exception 'membro_anonimizado'; end if;
  if v.status = 'ativo' then raise exception 'estado_invalido'; end if;
  update public.perfil set status = 'ativo' where id = p_perfil;
  perform private.liberar_acesso(p_perfil);
  perform private.registrar_auditoria(auth.uid(), 'membro_reativado', 'perfil', p_perfil::text, v_mot,
                                      jsonb_build_object('estado_anterior', v.status));
end;
$$;

-- Anonimiza um membro já desativado: apaga os dados pessoais (perfil, e-mail, identidades, 2FA, relações),
-- mantém o registro e o conteúdo oculto. Irreversível.
create function public.admin_anonimizar(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status <> 'desativado' or v.anonimizado_em is not null then raise exception 'estado_invalido'; end if;

  update public.perfil
     set nome = 'Ex-membro', usuario = 'ex.' || substr(replace(p_perfil::text, '-', ''), 1, 12),
         bio = '', cargo = null, setor = null, avatar_path = null, anonimizado_em = now()
   where id = p_perfil;
  update auth.users
     set email = 'anonimo-' || p_perfil::text || '@anonimizado.invalid', phone = null,
         raw_user_meta_data = '{}'::jsonb, encrypted_password = null
   where id = p_perfil;
  delete from auth.identities where user_id = p_perfil;
  delete from auth.mfa_factors where user_id = p_perfil;
  update public.convite
     set email = 'anonimo-' || p_perfil::text || '@anonimizado.invalid', usuario_reservado = null, cargo = null, setor = null
   where usado_por = p_perfil;
  delete from public.seguidor where seguidor_id = p_perfil or seguido_id = p_perfil;
  delete from public.notificacao where destinatario_id = p_perfil or ator_id = p_perfil;
  perform private.registrar_auditoria(auth.uid(), 'membro_anonimizado', 'perfil', p_perfil::text, v_mot);
end;
$$;

-- Apaga de vez um membro desativado. Os arquivos no Storage precisam ter sido removidos antes (pela API),
-- senão fica arquivo órfão: por isso a função recusa enquanto houver.
create function public.admin_apagar_membro(p_perfil uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status <> 'desativado' then raise exception 'estado_invalido'; end if;
  if private.arquivos_do_membro(p_perfil) > 0 then raise exception 'arquivos_pendentes'; end if;
  perform private.registrar_auditoria(auth.uid(), 'membro_apagado', 'perfil', p_perfil::text, v_mot);
  delete from auth.users where id = p_perfil;
end;
$$;

-- Lista (até 1000) os caminhos de arquivo de um membro no Storage, para o servidor removê-los pela API.
create function public.listar_arquivos_membro(p_perfil uuid) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.eh_admin() or (p_perfil = auth.uid() and private.membro_ativo() and private.exclusao_solicitada(p_perfil))) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
  select o.name from storage.objects o
   where o.bucket_id = 'posts' and (storage.foldername(o.name))[1] = p_perfil::text
   order by o.name limit 1000;
end;
$$;

-- ---------------------------------------------------------------------------
-- Exclusão total pelo próprio titular (em duas etapas: iniciar, remover arquivos pela API, concluir)
-- ---------------------------------------------------------------------------
create function public.iniciar_exclusao_conta() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() or not private.mfa_ok_titular() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if exists (select 1 from public.perfil where id = v_uid and papel <> 'membro') then
    raise exception 'acao_nao_permitida';
  end if;
  update public.perfil set exclusao_solicitada_em = coalesce(exclusao_solicitada_em, now()) where id = v_uid;
end;
$$;

create function public.apagar_minha_conta() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.perfil;
begin
  if v_uid is null or not private.membro_ativo() or not private.mfa_ok_titular() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v from public.perfil where id = v_uid for update;
  if v.papel <> 'membro' then raise exception 'acao_nao_permitida'; end if;
  if v.exclusao_solicitada_em is null then raise exception 'exclusao_nao_iniciada'; end if;
  if private.arquivos_do_membro(v_uid) > 0 then raise exception 'arquivos_pendentes'; end if;
  perform private.registrar_auditoria(null, 'conta_excluida_pelo_titular', 'perfil', v_uid::text);
  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS, Storage e grants
-- ---------------------------------------------------------------------------
create policy denuncia_select on public.denuncia for select to authenticated
  using ((select private.eh_admin()));
grant select on public.denuncia to authenticated;

-- O titular pode apagar os próprios arquivos mesmo já ligados a posts, mas só depois de iniciar a exclusão da conta.
drop policy posts_storage_delete on storage.objects;
create policy posts_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
      not exists (select 1 from public.post_imagem pi where pi.arquivo_path = name)
      or (select private.membro_ativo()) and (select private.exclusao_solicitada((select auth.uid())))
    )
  );
-- Admin (com 2FA) lê e apaga arquivos de qualquer pasta, para concluir a exclusão de um membro.
create policy posts_storage_select_admin on storage.objects for select to authenticated
  using (bucket_id = 'posts' and (select private.eh_admin()));
create policy posts_storage_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (select private.eh_admin()));

revoke all on function
  public.denunciar(public.alvo_denuncia, uuid, public.motivo_denuncia, text),
  public.admin_listar_denuncias(public.status_denuncia, timestamptz, uuid, integer),
  public.admin_resolver_denuncia(uuid, boolean, text, text),
  public.admin_remover_post(uuid, text), public.admin_remover_comentario(uuid, text),
  public.admin_listar_membros(text, text, uuid, integer),
  public.admin_suspender(uuid, text), public.admin_desativar(uuid, text), public.admin_reativar(uuid, text),
  public.admin_anonimizar(uuid, text), public.admin_apagar_membro(uuid, text),
  public.listar_arquivos_membro(uuid), public.iniciar_exclusao_conta(), public.apagar_minha_conta()
  from public, anon;
grant execute on function
  public.denunciar(public.alvo_denuncia, uuid, public.motivo_denuncia, text),
  public.admin_listar_denuncias(public.status_denuncia, timestamptz, uuid, integer),
  public.admin_resolver_denuncia(uuid, boolean, text, text),
  public.admin_remover_post(uuid, text), public.admin_remover_comentario(uuid, text),
  public.admin_listar_membros(text, text, uuid, integer),
  public.admin_suspender(uuid, text), public.admin_desativar(uuid, text), public.admin_reativar(uuid, text),
  public.admin_anonimizar(uuid, text), public.admin_apagar_membro(uuid, text),
  public.listar_arquivos_membro(uuid), public.iniciar_exclusao_conta(), public.apagar_minha_conta()
  to authenticated;
