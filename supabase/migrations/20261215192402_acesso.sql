-- Ticket 02: acesso. Perfil, convite, consentimento, auditoria, RLS e o gatilho que só deixa
-- criar conta em auth.users com convite válido (uso único, preso ao e-mail, 7 dias).
-- O banco é a autoridade: mesmo com o cadastro público ligado no Auth, ninguém entra sem convite.

create type public.papel_membro as enum ('membro', 'admin');
create type public.status_membro as enum ('ativo', 'suspenso', 'desativado');

-- ---------------------------------------------------------------------------
-- Regras de @usuario (3 a 30 caracteres: a-z, 0-9, _ e ponto; sem ponto no início, no fim ou duplo)
-- ---------------------------------------------------------------------------
create function private.usuario_formato_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p ~ '^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$' and p !~ '\.\.';
$$;

create function private.usuario_reservado_sistema(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p = any (array['admin', 'administrador', 'suporte', 'estagram', 'e.stagram', 'e_stagram',
                        'root', 'sistema', 'moderacao', 'moderador', 'ajuda', 'contato']);
$$;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.perfil (
  id uuid primary key references auth.users (id) on delete cascade,
  usuario text not null unique check (private.usuario_formato_ok(usuario)),
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 160),
  cargo text check (cargo is null or char_length(cargo) between 1 and 60),
  setor text check (setor is null or char_length(setor) between 1 and 60),
  avatar_path text,
  papel public.papel_membro not null default 'membro',
  status public.status_membro not null default 'ativo',
  usuario_alterado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.perfil enable row level security;
create trigger perfil_atualizado_em before update on public.perfil
  for each row execute function private.definir_atualizado_em();

create table public.convite (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null check (char_length(email::text) between 3 and 254),
  token_hash bytea not null unique,
  papel public.papel_membro not null default 'membro',
  cargo text check (cargo is null or char_length(cargo) between 1 and 60),
  setor text check (setor is null or char_length(setor) between 1 and 60),
  usuario_reservado text check (usuario_reservado is null or private.usuario_formato_ok(usuario_reservado)),
  criado_por uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default (now() + interval '7 days'),
  usado_em timestamptz,
  usado_por uuid references public.perfil (id) on delete set null,
  revogado_em timestamptz
);
alter table public.convite enable row level security;
create unique index convite_email_aberto on public.convite (email) where usado_em is null and revogado_em is null;
create unique index convite_usuario_reservado_aberto on public.convite (usuario_reservado)
  where usado_em is null and revogado_em is null and usuario_reservado is not null;
create index convite_criado_por_idx on public.convite (criado_por, criado_em desc);

create table public.documento_legal (
  documento text not null check (documento in ('termo_uso', 'aviso_privacidade')),
  versao text not null,
  vigente boolean not null default true,
  publicado_em timestamptz not null default now(),
  primary key (documento, versao)
);
alter table public.documento_legal enable row level security;
insert into public.documento_legal (documento, versao) values
  ('termo_uso', '2026-12-15'),
  ('aviso_privacidade', '2026-12-15');

create table public.consentimento (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  documento text not null,
  versao text not null,
  aceito_em timestamptz not null default now(),
  foreign key (documento, versao) references public.documento_legal (documento, versao),
  unique (perfil_id, documento, versao)
);
alter table public.consentimento enable row level security;

-- Sem FK em ator: o registro sobrevive à exclusão do membro (e é imutável, ver gatilho abaixo).
-- Nunca guardar e-mail, token ou segredo em detalhes.
create table public.log_auditoria (
  id bigint generated always as identity primary key,
  ator uuid,
  acao text not null,
  alvo_tipo text,
  alvo_id text,
  motivo text,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
alter table public.log_auditoria enable row level security;
create index log_auditoria_criado_em_idx on public.log_auditoria (criado_em desc);

create function private.bloquear_alteracao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'log_imutavel' using errcode = '42501';
end;
$$;
create trigger log_auditoria_imutavel before update or delete on public.log_auditoria
  for each row execute function private.bloquear_alteracao();
create trigger log_auditoria_sem_truncate before truncate on public.log_auditoria
  for each statement execute function private.bloquear_alteracao();

-- ---------------------------------------------------------------------------
-- Auxiliares de autorização (usados nas políticas e nas funções)
-- ---------------------------------------------------------------------------
create function private.membro_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfil p
    where p.id = (select auth.uid()) and p.status = 'ativo'
  );
$$;

-- Admin só vale com 2FA concluída nesta sessão (aal2).
create function private.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.perfil p
           where p.id = (select auth.uid()) and p.status = 'ativo' and p.papel = 'admin'
         )
         and coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

create function private.registrar_auditoria(
  p_ator uuid, p_acao text, p_alvo_tipo text, p_alvo_id text, p_motivo text default null,
  p_detalhes jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.log_auditoria (ator, acao, alvo_tipo, alvo_id, motivo, detalhes)
  values (p_ator, p_acao, p_alvo_tipo, p_alvo_id, p_motivo, p_detalhes);
$$;

create function private.gerar_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
$$;

-- Devolve null se o @usuario pode ser usado, ou o motivo (formato, reservado, indisponivel).
-- p_convite_id: convite em uso (pode reservar o próprio @usuario).
create function private.usuario_motivo_indisponivel(p_usuario text, p_convite_id uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_reservado text;
begin
  if p_usuario is null or not private.usuario_formato_ok(p_usuario) then
    return 'formato';
  end if;
  if p_convite_id is not null then
    select c.usuario_reservado into v_reservado from public.convite c where c.id = p_convite_id;
  end if;
  if v_reservado is not null then
    if p_usuario <> v_reservado then return 'reservado'; end if;
  else
    if private.usuario_reservado_sistema(p_usuario) then return 'reservado'; end if;
    if exists (
      select 1 from public.convite c
      where c.usuario_reservado = p_usuario and c.usado_em is null and c.revogado_em is null
        and c.expira_em > now()
    ) then
      return 'reservado';
    end if;
  end if;
  if exists (select 1 from public.perfil p where p.usuario = p_usuario) then
    return 'indisponivel';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Gatilhos em auth.users: só nasce conta com convite válido
-- ---------------------------------------------------------------------------
create function private.cadastro_validar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_token text := v_meta ->> 'convite';
  v_convite public.convite;
  v_usuario text := lower(btrim(coalesce(v_meta ->> 'usuario', '')));
  v_nome text := btrim(coalesce(v_meta ->> 'nome', ''));
  v_motivo text;
begin
  if v_token is null or char_length(v_token) not between 20 and 100 or new.email is null then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  select * into v_convite from public.convite c
  where c.token_hash = extensions.digest(v_token, 'sha256')
    and c.usado_em is null and c.revogado_em is null and c.expira_em > now()
  for update;

  -- Mesma mensagem para token errado, usado, expirado ou e-mail diferente (sem enumeração).
  if not found or v_convite.email <> new.email::extensions.citext then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido' using errcode = 'P0001';
  end if;

  v_motivo := private.usuario_motivo_indisponivel(v_usuario, v_convite.id);
  if v_motivo is not null then
    raise exception 'usuario_%', v_motivo using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.documento_legal d
                 where d.documento = 'termo_uso' and d.versao = v_meta ->> 'termo_uso' and d.vigente)
     or not exists (select 1 from public.documento_legal d
                    where d.documento = 'aviso_privacidade' and d.versao = v_meta ->> 'aviso_privacidade' and d.vigente)
  then
    raise exception 'consentimento_obrigatorio' using errcode = 'P0001';
  end if;

  -- O token nunca fica gravado em auth.users; convite_id vem do banco, não do cliente.
  new.raw_user_meta_data := (v_meta - 'convite')
    || jsonb_build_object('convite_id', v_convite.id, 'usuario', v_usuario, 'nome', v_nome);
  return new;
end;
$$;

create function private.cadastro_concluir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := new.raw_user_meta_data;
  v_convite public.convite;
begin
  select * into v_convite from public.convite c
  where c.id = (v_meta ->> 'convite_id')::uuid and c.usado_em is null and c.revogado_em is null
  for update;
  if not found then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  insert into public.perfil (id, usuario, nome, cargo, setor, papel)
  values (new.id, v_meta ->> 'usuario', v_meta ->> 'nome', v_convite.cargo, v_convite.setor, v_convite.papel);

  insert into public.consentimento (perfil_id, documento, versao) values
    (new.id, 'termo_uso', v_meta ->> 'termo_uso'),
    (new.id, 'aviso_privacidade', v_meta ->> 'aviso_privacidade');

  update public.convite set usado_em = now(), usado_por = new.id where id = v_convite.id;

  perform private.registrar_auditoria(new.id, 'cadastro_concluido', 'perfil', new.id::text);
  return new;
end;
$$;

create trigger cadastro_validar before insert on auth.users
  for each row execute function private.cadastro_validar();
create trigger cadastro_concluir after insert on auth.users
  for each row execute function private.cadastro_concluir();

-- ---------------------------------------------------------------------------
-- Funções expostas (RPC)
-- ---------------------------------------------------------------------------

-- Tela de convite (anônimo): confirma o token e, se informado, a disponibilidade do @usuario.
-- Só revela algo a quem tem um token válido; resposta idêntica para qualquer token inválido.
create function public.pre_cadastro(p_token text, p_usuario text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_convite public.convite;
  v_res jsonb;
begin
  if p_token is null or char_length(p_token) not between 20 and 100 then
    return jsonb_build_object('valido', false);
  end if;
  select * into v_convite from public.convite c
  where c.token_hash = extensions.digest(p_token, 'sha256')
    and c.usado_em is null and c.revogado_em is null and c.expira_em > now();
  if not found then
    return jsonb_build_object('valido', false);
  end if;
  v_res := jsonb_build_object(
    'valido', true, 'email', v_convite.email, 'cargo', v_convite.cargo, 'setor', v_convite.setor,
    'usuario_reservado', v_convite.usuario_reservado
  );
  if p_usuario is not null then
    v_res := v_res || jsonb_build_object(
      'usuario_motivo', private.usuario_motivo_indisponivel(lower(btrim(p_usuario)), v_convite.id)
    );
  end if;
  return v_res;
end;
$$;

create function public.criar_convite(
  p_email text, p_cargo text default null, p_setor text default null, p_usuario_reservado text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator uuid := auth.uid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_usuario text := nullif(lower(btrim(coalesce(p_usuario_reservado, ''))), '');
  v_token text;
  v_id uuid;
  v_expira timestamptz;
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'email_invalido' using errcode = 'P0001';
  end if;
  if (select count(*) from public.convite c
      where c.criado_por = v_ator and c.criado_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_convites' using errcode = 'P0001';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'ja_cadastrado' using errcode = 'P0001';
  end if;
  if v_usuario is not null then
    if private.usuario_motivo_indisponivel(v_usuario) is not null then
      raise exception 'usuario_indisponivel' using errcode = 'P0001';
    end if;
  end if;

  update public.convite set revogado_em = now()
  where email = v_email::extensions.citext and usado_em is null and revogado_em is null and expira_em <= now();
  if exists (select 1 from public.convite c
             where c.email = v_email::extensions.citext and c.usado_em is null and c.revogado_em is null) then
    raise exception 'convite_aberto' using errcode = 'P0001';
  end if;

  v_token := private.gerar_token();
  insert into public.convite (email, token_hash, cargo, setor, usuario_reservado, criado_por)
  values (v_email, extensions.digest(v_token, 'sha256'), nullif(btrim(coalesce(p_cargo, '')), ''),
          nullif(btrim(coalesce(p_setor, '')), ''), v_usuario, v_ator)
  returning id, expira_em into v_id, v_expira;

  perform private.registrar_auditoria(v_ator, 'convite_criado', 'convite', v_id::text);
  -- O token só existe aqui, nesta resposta. No banco fica apenas o hash.
  return jsonb_build_object('id', v_id, 'token', v_token, 'expira_em', v_expira);
end;
$$;

create function public.revogar_convite(p_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  update public.convite set revogado_em = now()
  where id = p_id and usado_em is null and revogado_em is null;
  if not found then
    raise exception 'convite_nao_encontrado' using errcode = 'P0001';
  end if;
  perform private.registrar_auditoria(auth.uid(), 'convite_revogado', 'convite', p_id::text, p_motivo);
end;
$$;

create function public.reemitir_convite(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antigo public.convite;
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v_antigo from public.convite c where c.id = p_id for update;
  if not found or v_antigo.usado_em is not null then
    raise exception 'convite_nao_encontrado' using errcode = 'P0001';
  end if;
  update public.convite set revogado_em = now() where id = p_id and revogado_em is null;
  perform private.registrar_auditoria(auth.uid(), 'convite_reemitido', 'convite', p_id::text);
  return public.criar_convite(v_antigo.email::text, v_antigo.cargo, v_antigo.setor, v_antigo.usuario_reservado);
end;
$$;

create function public.listar_convites()
returns table (
  id uuid, email text, papel public.papel_membro, cargo text, setor text, usuario_reservado text,
  criado_em timestamptz, expira_em timestamptz, usado_em timestamptz, revogado_em timestamptz, estado text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
  select c.id, c.email::text, c.papel, c.cargo, c.setor, c.usuario_reservado,
         c.criado_em, c.expira_em, c.usado_em, c.revogado_em,
         case when c.usado_em is not null then 'usado'
              when c.revogado_em is not null then 'revogado'
              when c.expira_em <= now() then 'expirado'
              else 'aberto' end
  from public.convite c
  order by c.criado_em desc
  limit 200;
end;
$$;

create function public.atualizar_perfil(
  p_nome text, p_usuario text, p_bio text, p_cargo text, p_setor text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := auth.uid();
  v_atual public.perfil;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_usuario text := lower(btrim(coalesce(p_usuario, '')));
  v_bio text := coalesce(p_bio, '');
  v_cargo text := nullif(btrim(coalesce(p_cargo, '')), '');
  v_setor text := nullif(btrim(coalesce(p_setor, '')), '');
  v_motivo text;
begin
  if not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido' using errcode = 'P0001';
  end if;
  if char_length(v_bio) > 160 then
    raise exception 'bio_invalida' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_cargo, '')) > 60 or char_length(coalesce(v_setor, '')) > 60 then
    raise exception 'cargo_setor_invalido' using errcode = 'P0001';
  end if;

  select * into v_atual from public.perfil where id = v_id for update;

  if v_usuario <> v_atual.usuario then
    v_motivo := private.usuario_motivo_indisponivel(v_usuario);
    if v_motivo is not null then
      raise exception 'usuario_%', v_motivo using errcode = 'P0001';
    end if;
    if v_atual.usuario_alterado_em is not null and v_atual.usuario_alterado_em > now() - interval '30 days' then
      raise exception 'usuario_troca_recente' using errcode = 'P0001';
    end if;
    update public.perfil set usuario = v_usuario, usuario_alterado_em = now() where id = v_id;
  end if;

  update public.perfil set nome = v_nome, bio = v_bio, cargo = v_cargo, setor = v_setor where id = v_id;
end;
$$;

create function public.aceitar_documento(p_documento text, p_versao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not exists (select 1 from public.documento_legal d
                 where d.documento = p_documento and d.versao = p_versao and d.vigente) then
    raise exception 'documento_invalido' using errcode = 'P0001';
  end if;
  insert into public.consentimento (perfil_id, documento, versao)
  values (auth.uid(), p_documento, p_versao)
  on conflict do nothing;
end;
$$;

-- Só para o operador, no editor SQL do Supabase (papel postgres). Cria o primeiro convite de admin.
-- Não é chamável por nenhuma conta da aplicação. O token aparece só na resposta.
create function private.criar_convite_inicial_admin(p_email text, p_usuario_reservado text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_usuario text := nullif(lower(btrim(coalesce(p_usuario_reservado, ''))), '');
  v_token text;
begin
  if exists (select 1 from public.perfil where papel = 'admin') then
    raise exception 'ja_existe_admin' using errcode = 'P0001';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'email_invalido' using errcode = 'P0001';
  end if;
  if v_usuario is not null and not private.usuario_formato_ok(v_usuario) then
    raise exception 'usuario_invalido' using errcode = 'P0001';
  end if;
  update public.convite set revogado_em = now()
  where papel = 'admin' and usado_em is null and revogado_em is null;
  v_token := private.gerar_token();
  insert into public.convite (email, token_hash, papel, usuario_reservado)
  values (v_email, extensions.digest(v_token, 'sha256'), 'admin', v_usuario);
  return v_token;
end;
$$;

-- ---------------------------------------------------------------------------
-- Políticas (RLS) e grants. Nada sem grant explícito.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant usage on schema private to authenticated;
grant execute on function private.membro_ativo() to authenticated;
grant execute on function private.eh_admin() to authenticated;

-- perfil: membro ativo vê perfis ativos e o próprio; suspensos/desativados somem para os outros.
create policy perfil_select on public.perfil for select to authenticated
  using ((select private.membro_ativo()) and (status = 'ativo' or id = (select auth.uid())));
grant select on public.perfil to authenticated;

create policy consentimento_select_proprio on public.consentimento for select to authenticated
  using (perfil_id = (select auth.uid()));
grant select on public.consentimento to authenticated;

create policy documento_legal_select on public.documento_legal for select to anon, authenticated
  using (true);
grant select on public.documento_legal to anon, authenticated;

create policy log_auditoria_select_admin on public.log_auditoria for select to authenticated
  using ((select private.eh_admin()));
grant select on public.log_auditoria to authenticated;

-- convite: RLS ligada, sem política e sem grant. Só as funções acima tocam na tabela.

grant execute on function public.pre_cadastro(text, text) to anon, authenticated;
grant execute on function public.criar_convite(text, text, text, text) to authenticated;
grant execute on function public.revogar_convite(uuid, text) to authenticated;
grant execute on function public.reemitir_convite(uuid) to authenticated;
grant execute on function public.listar_convites() to authenticated;
grant execute on function public.atualizar_perfil(text, text, text, text, text) to authenticated;
grant execute on function public.aceitar_documento(text, text) to authenticated;
