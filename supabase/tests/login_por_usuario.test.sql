-- Testes SQL: login por @usuário, email_do_login (ticket 58). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: a migration 20261223180000_login_por_usuario.sql e este arquivo juntos, na mesma transação, e depois
-- confira que não sobrou schema teste, usuário nem convite de teste. Não supõe tabelas vazias: usa só os ids criados aqui.
begin;

create schema teste;
grant usage on schema teste to anon, authenticated;
create function teste.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is not true then raise exception 'FALHA: %', p_msg; end if; end $$;
create function teste.erro(p_sql text, p_esperado text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm !~ p_esperado then raise exception 'FALHA: esperava erro "%" mas veio "%" em: %', p_esperado, sqlerrm, p_sql; end if;
    return;
  end;
  raise exception 'FALHA: esperava erro "%" mas não houve erro em: %', p_esperado, p_sql;
end $$;
create function teste.como(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function teste.como_anonimo() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;
create function teste.voltar() returns void language plpgsql as $$
begin perform set_config('role', 'none', true); perform set_config('request.jwt.claims', '', true); end $$;
create function teste.membro(p_email text, p_usuario text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_tok text := 'token-teste-' || p_usuario || '-0123456789abcdef';
begin
  insert into public.convite (email, token_hash, usuario_reservado) values (p_email, extensions.digest(v_tok, 'sha256'), p_usuario);
  insert into auth.users (id, email, raw_user_meta_data) values (v_id, p_email, jsonb_build_object(
    'convite', v_tok, 'usuario', p_usuario, 'nome', initcap(p_usuario), 'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15'));
  return v_id;
end $$;
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_a uuid; v_b uuid; v_i integer;
begin
  v_a := teste.membro('login.teste@teste.invalid', 'login.teste');
  v_b := teste.membro('login.outra@teste.invalid', 'login.outra');
  -- Senhas reais (bcrypt custo 10, como o Auth grava).
  update auth.users set encrypted_password = extensions.crypt('Senha-Teste-123', extensions.gen_salt('bf', 10)) where id = v_a;
  update auth.users set encrypted_password = extensions.crypt('Outra-Senha-456', extensions.gen_salt('bf', 10)) where id = v_b;

  perform teste.como_anonimo();
  perform teste.ok(public.email_do_login('login.teste', 'Senha-Teste-123') = 'login.teste@teste.invalid', 'senha certa devolve o e-mail da própria conta');
  perform teste.ok(public.email_do_login(' @Login.Teste ', 'Senha-Teste-123') = 'login.teste@teste.invalid', 'aceita @ e maiúsculas');
  perform teste.ok(public.email_do_login('login.teste', 'errada') is null, 'senha errada: nulo');
  perform teste.ok(public.email_do_login('nao.existe.mesmo', 'Senha-Teste-123') is null, 'usuário inexistente: nulo');
  perform teste.ok(public.email_do_login('login.teste', '') is null, 'senha vazia: nulo');
  perform teste.ok(public.email_do_login(null, 'x') is null and public.email_do_login('login.teste', null) is null, 'nulos: nulo');
  perform teste.ok(public.email_do_login('a', 'x') is null and public.email_do_login('login teste; drop', 'x') is null, 'formato inválido: nulo');
  perform teste.ok(public.email_do_login('login.teste', repeat('x', 201)) is null, 'senha longa demais: nulo');
  perform teste.ok(public.email_do_login('login.teste', 'Outra-Senha-456') is null, 'senha de outra conta não vale');
  perform teste.voltar();

  -- Inexistente não deixa rastro; conta existente conta as falhas.
  perform teste.ok(not exists (select 1 from private.login_tentativa where usuario = 'nao.existe.mesmo'), 'inexistente não grava tentativa');
  perform teste.ok((select falhas from private.login_tentativa where usuario = 'login.teste') >= 1, 'falha registrada na conta existente');

  -- Acerto zera as falhas.
  perform teste.como_anonimo();
  perform public.email_do_login('login.teste', 'Senha-Teste-123');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from private.login_tentativa where usuario = 'login.teste'), 'acerto zera as falhas');

  -- 10 erros bloqueiam (mesmo com a senha certa); o bloqueio é por usuário; passada a janela, volta.
  perform teste.como_anonimo();
  for v_i in 1..10 loop perform public.email_do_login('login.outra', 'errada-' || v_i); end loop;
  perform teste.ok(public.email_do_login('login.outra', 'Outra-Senha-456') is null, 'bloqueado após 10 erros');
  perform teste.ok(public.email_do_login('login.teste', 'Senha-Teste-123') = 'login.teste@teste.invalid', 'bloqueio é por usuário');
  perform teste.voltar();
  update private.login_tentativa set desde = now() - interval '16 minutes' where usuario = 'login.outra';
  perform teste.como_anonimo();
  perform teste.ok(public.email_do_login('login.outra', 'Outra-Senha-456') = 'login.outra@teste.invalid', 'janela passou: volta a funcionar');
  perform teste.voltar();

  -- Tabela de tentativas e auth.users fechadas para os clientes.
  perform teste.como_anonimo();
  perform teste.erro('select 1 from private.login_tentativa', 'permission denied');
  perform teste.erro('select 1 from auth.users', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_a);
  perform teste.erro('select 1 from private.login_tentativa', 'permission denied');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
