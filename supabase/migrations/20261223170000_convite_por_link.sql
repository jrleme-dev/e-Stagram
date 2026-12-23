-- Ticket 56: convite por link, sem e-mail. O admin gera o link (uso único, 7 dias, @usuario/cargo/setor opcionais) e envia como quiser;
-- a pessoa informa o próprio e-mail no cadastro. O Auth continua exigindo a confirmação do e-mail (a conta só entra depois dela).
-- Convites antigos, presos a e-mail, continuam valendo como estão. Ao usar um convite sem e-mail, o e-mail digitado é gravado nele
-- (o admin vê quem usou). Sem manutenção obrigatória: coluna passa a aceitar nulo e funções são recriadas com a mesma assinatura.

alter table public.convite alter column email drop not null;

create or replace function private.cadastro_validar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_token text := v_meta ->> 'convite';
  v_convite public.convite;
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_usuario text := lower(btrim(coalesce(v_meta ->> 'usuario', '')));
  v_nome text := btrim(coalesce(v_meta ->> 'nome', ''));
  v_motivo text;
begin
  if v_token is null or char_length(v_token) not between 20 and 100 or v_email = '' then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  select * into v_convite from public.convite c
  where c.token_hash = extensions.digest(v_token, 'sha256')
    and c.usado_em is null and c.revogado_em is null and c.expira_em > now()
  for update;

  -- Mesma mensagem para token errado, usado, expirado ou (convite preso a e-mail) e-mail diferente: sem enumeração.
  if not found then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;
  if v_convite.email is not null then
    if lower(v_convite.email::text) <> v_email then
      raise exception 'convite_invalido' using errcode = 'P0001';
    end if;
  elsif v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    -- Convite por link: o e-mail é o que a pessoa digitou; só o formato é conferido aqui (a confirmação é do Auth).
    raise exception 'email_invalido' using errcode = 'P0001';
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

create or replace function private.cadastro_concluir()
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

  -- Convite por link: registra o e-mail de quem usou (o admin vê no painel; e-mail nunca aparece para outros membros).
  update public.convite
     set usado_em = now(), usado_por = new.id,
         email = coalesce(email, lower(btrim(new.email))::extensions.citext)
   where id = v_convite.id;

  perform private.registrar_auditoria(new.id, 'cadastro_concluido', 'perfil', new.id::text);
  return new;
end;
$$;

-- p_email passa a ser opcional (nulo ou vazio = convite por link, sem e-mail). Mesma assinatura de antes.
create or replace function public.criar_convite(
  p_email text default null, p_cargo text default null, p_setor text default null, p_usuario_reservado text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator uuid := auth.uid();
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_usuario text := nullif(lower(btrim(coalesce(p_usuario_reservado, ''))), '');
  v_token text;
  v_id uuid;
  v_expira timestamptz;
begin
  if not private.eh_admin() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254) then
    raise exception 'email_invalido' using errcode = 'P0001';
  end if;
  if (select count(*) from public.convite c
      where c.criado_por = v_ator and c.criado_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_convites' using errcode = 'P0001';
  end if;
  if v_usuario is not null then
    if private.usuario_motivo_indisponivel(v_usuario) is not null then
      raise exception 'usuario_indisponivel' using errcode = 'P0001';
    end if;
  end if;

  if v_email is not null then
    if exists (select 1 from auth.users u where lower(u.email) = v_email) then
      raise exception 'ja_cadastrado' using errcode = 'P0001';
    end if;
    update public.convite set revogado_em = now()
    where email = v_email::extensions.citext and usado_em is null and revogado_em is null and expira_em <= now();
    if exists (select 1 from public.convite c
               where c.email = v_email::extensions.citext and c.usado_em is null and c.revogado_em is null) then
      raise exception 'convite_aberto' using errcode = 'P0001';
    end if;
  end if;

  v_token := private.gerar_token();
  insert into public.convite (email, token_hash, cargo, setor, usuario_reservado, criado_por)
  values (v_email, extensions.digest(v_token, 'sha256'), nullif(btrim(coalesce(p_cargo, '')), ''),
          nullif(btrim(coalesce(p_setor, '')), ''), v_usuario, v_ator)
  returning id, expira_em into v_id, v_expira;

  perform private.registrar_auditoria(v_ator, 'convite_criado', 'convite', v_id::text, null,
                                      jsonb_build_object('por_link', v_email is null));
  -- O token só existe aqui, nesta resposta. No banco fica apenas o hash.
  return jsonb_build_object('id', v_id, 'token', v_token, 'expira_em', v_expira);
end;
$$;
-- create or replace preserva os privilégios (execute só para authenticated; a função confere o admin com 2FA por dentro).
