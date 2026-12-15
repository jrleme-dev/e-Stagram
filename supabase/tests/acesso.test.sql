-- Testes de acesso (ticket 02): convite, cadastro, RLS, 2FA do admin, perfil e auditoria.
-- Roda em transação e desfaz tudo no fim. Qualquer falha aborta com a mensagem "FALHA: ...".
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/acesso.test.sql
-- Também pode ser colado no editor SQL do Supabase (projeto de DEV).
begin;

create schema teste;
grant usage on schema teste to anon, authenticated;

create function teste.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALHA: %', p_msg; end if;
end $$;

-- Executa o SQL e exige erro contendo p_esperado (permission denied, convite_invalido...).
create function teste.erro(p_sql text, p_esperado text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(p_esperado in sqlerrm) = 0 then
      raise exception 'FALHA: esperava erro "%" mas veio "%" em: %', p_esperado, sqlerrm, p_sql;
    end if;
    return;
  end;
  raise exception 'FALHA: esperava erro "%" mas não houve erro em: %', p_esperado, p_sql;
end $$;

create function teste.contar(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') t' into n;
  return n;
end $$;

create function teste.como(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function teste.como_anonimo() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;

create function teste.voltar() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant execute on all functions in schema teste to anon, authenticated;

-- Simula o cadastro feito pelo Auth (insert em auth.users com metadados do formulário).
create function teste.cadastrar(
  p_email text, p_token text, p_usuario text, p_nome text default 'Fulano',
  p_termo text default '2026-12-15', p_aviso text default '2026-12-15'
) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, p_email, jsonb_build_object(
    'convite', p_token, 'usuario', p_usuario, 'nome', p_nome, 'termo_uso', p_termo, 'aviso_privacidade', p_aviso));
  return v_id;
end $$;

do $teste$
declare
  v_tok_admin text;
  v_admin uuid;
  v_tok text;
  v_conv jsonb;
  v_bob uuid;
  v_alice uuid;
  v_res jsonb;
  v_n bigint;
begin
  -- ===== 1. Bootstrap do primeiro admin e barreira de cadastro =====
  v_tok_admin := private.criar_convite_inicial_admin('adm@teste.invalid', 'junior.leme');
  perform teste.ok(v_tok_admin is not null and char_length(v_tok_admin) >= 40, 'token do admin gerado');

  perform teste.erro($$insert into auth.users (id, email) values (gen_random_uuid(), 'sem@teste.invalid')$$, 'convite_invalido');
  perform teste.erro($$select teste.cadastrar('adm@teste.invalid', 'tokenerradotokenerradotokenerrado', 'junior.leme')$$, 'convite_invalido');
  perform teste.erro(format($q$select teste.cadastrar('errado@teste.invalid', %L, 'junior.leme')$q$, v_tok_admin), 'convite_invalido');
  perform teste.erro(format($q$select teste.cadastrar('adm@teste.invalid', %L, 'outro.nome')$q$, v_tok_admin), 'usuario_reservado');
  perform teste.erro(format($q$select teste.cadastrar('adm@teste.invalid', %L, 'junior.leme', 'Junior', '1999-01-01')$q$, v_tok_admin), 'consentimento_obrigatorio');
  perform teste.erro(format($q$select teste.cadastrar('adm@teste.invalid', %L, 'junior.leme', '   ')$q$, v_tok_admin), 'nome_invalido');

  v_admin := teste.cadastrar('Adm@Teste.invalid', v_tok_admin, 'Junior.Leme', 'Junior Leme');
  perform teste.ok((select papel = 'admin' and usuario = 'junior.leme' from public.perfil where id = v_admin), 'admin criado com @usuario em minúsculas');
  perform teste.ok((select usado_por = v_admin and usado_em is not null from public.convite where papel = 'admin'), 'convite do admin consumido');
  perform teste.ok((select count(*) = 2 from public.consentimento where perfil_id = v_admin), 'dois consentimentos registrados');
  perform teste.ok((select not (raw_user_meta_data ? 'convite') from auth.users where id = v_admin), 'token não fica gravado em auth.users');
  perform teste.ok((select count(*) = 1 from public.log_auditoria where acao = 'cadastro_concluido' and ator = v_admin), 'cadastro auditado');
  perform teste.erro(format($q$select teste.cadastrar('adm@teste.invalid', %L, 'junior.leme')$q$, v_tok_admin), 'convite_invalido');
  perform teste.erro($$select private.criar_convite_inicial_admin('outro@teste.invalid')$$, 'ja_existe_admin');

  -- ===== 2. Convites: só admin com 2FA (aal2) =====
  perform teste.como(v_admin, 'aal1');
  perform teste.erro($$select public.criar_convite('bob@teste.invalid')$$, 'sem_permissao');
  perform teste.erro($$select public.listar_convites()$$, 'sem_permissao');
  perform teste.voltar();

  perform teste.como(v_admin, 'aal2');
  v_conv := public.criar_convite('bob@teste.invalid', 'Engenharia', 'TI');
  perform teste.ok(v_conv ->> 'token' is not null, 'admin aal2 cria convite e recebe o token');
  perform teste.erro($$select public.criar_convite('bob@teste.invalid')$$, 'convite_aberto');
  perform teste.erro($$select public.criar_convite('Adm@Teste.invalid')$$, 'ja_cadastrado');
  perform teste.erro($$select public.criar_convite('nao-e-email')$$, 'email_invalido');
  perform teste.erro($$select public.criar_convite('x@teste.invalid', null, null, 'admin')$$, 'usuario_indisponivel');
  perform teste.ok((select count(*) = 1 from public.listar_convites() where estado = 'aberto' and email = 'bob@teste.invalid'), 'listar mostra convite aberto');
  perform teste.voltar();
  v_tok := v_conv ->> 'token';
  perform teste.ok((select token_hash <> convert_to(v_tok, 'utf8') from public.convite where email = 'bob@teste.invalid'), 'só o hash é guardado');

  -- pre_cadastro anônimo: token válido revela e-mail; qualquer inválido responde igual
  perform teste.como_anonimo();
  v_res := public.pre_cadastro(v_tok, 'bob.silva');
  perform teste.ok((v_res ->> 'valido')::boolean and v_res ->> 'email' = 'bob@teste.invalid' and v_res -> 'usuario_motivo' = 'null'::jsonb, 'pre_cadastro válido');
  perform teste.ok((public.pre_cadastro(v_tok, 'admin') ->> 'usuario_motivo') = 'reservado', 'pre_cadastro detecta nome reservado');
  perform teste.ok((public.pre_cadastro(v_tok, 'junior.leme') ->> 'usuario_motivo') = 'indisponivel', 'pre_cadastro detecta nome em uso');
  perform teste.ok(public.pre_cadastro('x' || v_tok, null) = '{"valido": false}'::jsonb, 'token inválido responde igual');
  perform teste.ok(public.pre_cadastro(null, null) = '{"valido": false}'::jsonb, 'token nulo responde igual');
  perform teste.voltar();

  -- ===== 3. Cadastro de membros e regras de @usuario =====
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, 'a..b')$q$, v_tok), 'usuario_formato');
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, '.bob')$q$, v_tok), 'usuario_formato');
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, 'ab')$q$, v_tok), 'usuario_formato');
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, 'bob silva')$q$, v_tok), 'usuario_formato');
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, 'admin')$q$, v_tok), 'usuario_reservado');
  perform teste.erro(format($q$select teste.cadastrar('bob@teste.invalid', %L, 'junior.leme')$q$, v_tok), 'usuario_indisponivel');
  v_bob := teste.cadastrar('bob@teste.invalid', v_tok, 'bob.silva', 'Bob Silva');
  perform teste.ok((select papel = 'membro' and cargo = 'Engenharia' and setor = 'TI' from public.perfil where id = v_bob), 'membro herda cargo e setor do convite');

  perform teste.como(v_admin, 'aal2');
  v_conv := public.criar_convite('alice@teste.invalid', null, null, 'alice.reservada');
  perform teste.erro($$select public.criar_convite('outra@teste.invalid', null, null, 'alice.reservada')$$, 'usuario_indisponivel');
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar('alice@teste.invalid', %L, 'alice.outra')$q$, v_conv ->> 'token'), 'usuario_reservado');
  v_alice := teste.cadastrar('alice@teste.invalid', v_conv ->> 'token', 'alice.reservada', 'Alice');
  perform teste.ok((select usuario = 'alice.reservada' from public.perfil where id = v_alice), 'convite com @usuario reservado');

  -- convite expirado e revogado
  perform teste.como(v_admin, 'aal2');
  v_conv := public.criar_convite('exp@teste.invalid');
  perform teste.voltar();
  update public.convite set expira_em = now() - interval '1 minute' where email = 'exp@teste.invalid';
  perform teste.erro(format($q$select teste.cadastrar('exp@teste.invalid', %L, 'exp.user')$q$, v_conv ->> 'token'), 'convite_invalido');
  perform teste.como_anonimo();
  perform teste.ok(public.pre_cadastro(v_conv ->> 'token', null) = '{"valido": false}'::jsonb, 'convite expirado inválido');
  perform teste.voltar();

  perform teste.como(v_admin, 'aal2');
  v_conv := public.criar_convite('exp@teste.invalid');  -- expirado antigo é revogado e um novo é emitido
  perform teste.ok((select count(*) = 2 from public.listar_convites() where email = 'exp@teste.invalid'), 'convite expirado não bloqueia novo');
  v_res := public.reemitir_convite((v_conv ->> 'id')::uuid);
  perform teste.ok((select estado = 'revogado' from public.listar_convites() where id = (v_conv ->> 'id')::uuid), 'reemitir revoga o anterior');
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar('exp@teste.invalid', %L, 'exp.user')$q$, v_conv ->> 'token'), 'convite_invalido');
  perform teste.como(v_admin, 'aal2');
  perform public.revogar_convite((v_res ->> 'id')::uuid, 'teste');
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar('exp@teste.invalid', %L, 'exp.user')$q$, v_res ->> 'token'), 'convite_invalido');

  -- limite de 20 convites por 24 h
  perform teste.como(v_admin, 'aal2');
  for i in 1..30 loop
    begin
      perform public.criar_convite('lote' || i || '@teste.invalid');
    exception when others then
      if sqlerrm <> 'limite_convites' then raise; end if;
      v_n := i;
      exit;
    end;
  end loop;
  perform teste.voltar();
  perform teste.ok(v_n is not null and v_n between 14 and 21, 'limite de convites por dia aplicado (parou em ' || coalesce(v_n::text, 'nunca') || ')');

  -- ===== 4. RLS e grants =====
  perform teste.como_anonimo();
  perform teste.erro($$select * from public.perfil$$, 'permission denied');
  perform teste.erro($$select * from public.convite$$, 'permission denied');
  perform teste.erro($$select * from public.consentimento$$, 'permission denied');
  perform teste.erro($$select * from public.log_auditoria$$, 'permission denied');
  perform teste.erro($$select public.criar_convite('z@teste.invalid')$$, 'permission denied');
  perform teste.ok(teste.contar($$select * from public.documento_legal$$) = 2, 'anônimo lê só documento_legal');
  perform teste.voltar();

  perform teste.como(v_bob, 'aal1');
  perform teste.erro($$select * from public.convite$$, 'permission denied');
  perform teste.erro($$update public.perfil set papel = 'admin'$$, 'permission denied');
  perform teste.erro($$insert into public.perfil (id, usuario, nome) values (gen_random_uuid(), 'hack', 'Hack')$$, 'permission denied');
  perform teste.erro($$delete from public.perfil$$, 'permission denied');
  perform teste.erro($$update public.log_auditoria set acao = 'x'$$, 'permission denied');
  perform teste.erro($$select private.criar_convite_inicial_admin('x@teste.invalid')$$, 'permission denied');
  perform teste.erro($$select private.registrar_auditoria(null, 'x', 'x', 'x')$$, 'permission denied');
  perform teste.ok(teste.contar($$select * from public.perfil$$) = 3, 'membro vê os 3 perfis ativos');
  perform teste.ok(teste.contar($$select * from public.consentimento$$) = 2, 'membro vê só o próprio consentimento');
  perform teste.ok(teste.contar($$select * from public.log_auditoria$$) = 0, 'membro não lê auditoria');
  perform teste.voltar();

  perform teste.como(v_admin, 'aal1');
  perform teste.ok(teste.contar($$select * from public.log_auditoria$$) = 0, 'admin sem 2FA não lê auditoria');
  perform teste.voltar();
  perform teste.como(v_admin, 'aal2');
  perform teste.ok(teste.contar($$select * from public.log_auditoria$$) > 0, 'admin com 2FA lê auditoria');
  perform teste.voltar();

  -- ===== 5. Perfil =====
  perform teste.como(v_bob);
  perform public.atualizar_perfil('Roberto Silva', 'bob.s', 'Olá!', 'Dev', null);
  perform teste.erro($$select public.atualizar_perfil('Roberto', 'bob.novo', '', null, null)$$, 'usuario_troca_recente');
  perform teste.erro($$select public.atualizar_perfil('Roberto', 'bob.s', repeat('a', 161), null, null)$$, 'bio_invalida');
  perform teste.erro($$select public.atualizar_perfil('', 'bob.s', '', null, null)$$, 'nome_invalido');
  perform teste.erro($$select public.atualizar_perfil('Roberto', 'junior.leme', '', null, null)$$, 'usuario');
  perform teste.erro($$select public.atualizar_perfil('Roberto', 'suporte', '', null, null)$$, 'usuario');
  perform teste.erro($$select public.aceitar_documento('termo_uso', '1900-01-01')$$, 'documento_invalido');
  perform public.aceitar_documento('termo_uso', '2026-12-15');
  perform teste.voltar();
  perform teste.ok((select nome = 'Roberto Silva' and usuario = 'bob.s' and bio = 'Olá!' and cargo = 'Dev' and setor is null from public.perfil where id = v_bob), 'perfil atualizado');
  update public.perfil set usuario_alterado_em = now() - interval '31 days' where id = v_bob;
  perform teste.como(v_bob);
  perform public.atualizar_perfil('Roberto Silva', 'bob.novo', '', 'Dev', null);
  perform teste.voltar();

  -- ===== 6. Suspensão: some para os outros e perde acesso =====
  update public.perfil set status = 'suspenso' where id = v_bob;
  perform teste.como(v_alice);
  perform teste.ok(teste.contar(format($q$select * from public.perfil where id = %L$q$, v_bob)) = 0, 'suspenso some do diretório');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.perfil$$) = 0, 'suspenso não lê nada');
  perform teste.erro($$select public.atualizar_perfil('X', 'bob.novo', '', null, null)$$, 'sem_permissao');
  perform teste.voltar();

  -- ===== 7. Auditoria imutável =====
  perform teste.erro($$update public.log_auditoria set acao = 'x'$$, 'log_imutavel');
  perform teste.erro($$delete from public.log_auditoria$$, 'log_imutavel');
  perform teste.erro($$truncate public.log_auditoria$$, 'log_imutavel');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'convite_criado') >= 3 and (select bool_and(detalhes = '{}'::jsonb) from public.log_auditoria), 'auditoria sem dados pessoais nos detalhes');
  perform teste.ok((select bool_and(coalesce(motivo, '') !~ '@') from public.log_auditoria), 'auditoria sem e-mail');
end
$teste$;

-- Regressão (achada no E2E): o GoTrue regrava raw_user_meta_data após o insert; o token do convite não pode voltar.
do $teste$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into public.convite (email, token_hash, usuario_reservado)
  values ('meta@teste.invalid', extensions.digest('token-de-teste-metadados-0123456789', 'sha256'), 'meta.teste');
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, 'meta@teste.invalid', jsonb_build_object(
    'convite', 'token-de-teste-metadados-0123456789', 'usuario', 'meta.teste', 'nome', 'Meta',
    'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15'));
  update auth.users
     set raw_user_meta_data = raw_user_meta_data || jsonb_build_object('convite', 'token-de-teste-metadados-0123456789', 'email_verified', true)
   where id = v_id;
  if exists (select 1 from auth.users where id = v_id and (raw_user_meta_data ? 'convite' or raw_user_meta_data ? 'convite_id')) then
    raise exception 'FALHA: token do convite permaneceu em auth.users';
  end if;
  if not exists (select 1 from auth.users where id = v_id and raw_user_meta_data ->> 'email_verified' = 'true') then
    raise exception 'FALHA: gatilho apagou metadados que não devia';
  end if;
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
