-- Testes SQL da troca de senha liberada pelo admin (ticket 46). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode com o erro final em vez de rollback (ver CLAUDE.md). Não supõe tabelas vazias.
begin;

create schema teste;
grant usage on schema teste to anon, authenticated;

create function teste.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALHA: %', p_msg; end if;
end $$;

create function teste.erro(p_sql text, p_esperado text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~ p_esperado then  -- p_esperado é uma expressão regular (aceita a|b)
      raise exception 'FALHA: esperava erro "%" mas veio "%" em: %', p_esperado, sqlerrm, p_sql;
    end if;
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
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant execute on all functions in schema teste to anon, authenticated;

create function teste.membro(p_email text, p_usuario text) returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
  v_tok text := 'token-teste-' || p_usuario || '-0123456789abcdef';
begin
  insert into public.convite (email, token_hash, usuario_reservado)
  values (p_email, extensions.digest(v_tok, 'sha256'), p_usuario);
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, p_email, jsonb_build_object(
    'convite', v_tok, 'usuario', p_usuario, 'nome', initcap(p_usuario),
    'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15'));
  return v_id;
end $$;

do $teste$
declare
  v_adm uuid; v_ana uuid; v_bob uuid; v_sus uuid; v_c text; v_c2 text; v_r uuid; v_n bigint; v_t smallint;
begin
  v_adm := teste.membro('adm.ts@teste.invalid', 'adm.ts');
  v_ana := teste.membro('ana.ts@teste.invalid', 'ana.ts');
  v_bob := teste.membro('bob.ts@teste.invalid', 'bob.ts');
  v_sus := teste.membro('sus.ts@teste.invalid', 'sus.ts');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Anônimo, membro comum e admin sem 2FA: nada.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'teste ok')$q$, v_ana), 'permission denied');
  perform teste.erro($q$select public.verificar_codigo_troca_senha('ana.ts', '123456')$q$, 'permission denied');
  perform teste.erro(format($q$select public.concluir_troca_senha(%L)$q$, v_ana), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro('select * from public.senha_codigo', 'permission denied');
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'teste ok')$q$, v_ana), 'sem_permissao');
  perform teste.erro($q$select public.verificar_codigo_troca_senha('ana.ts', '123456')$q$, 'permission denied');
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'teste ok')$q$, v_ana), 'sem_permissao');

  -- Admin com 2FA: motivo obrigatório, não vale para si, admin ou conta suspensa.
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'x')$q$, v_ana), 'motivo_invalido');
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'teste ok')$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.admin_liberar_troca_senha(%L, 'teste ok')$q$, v_sus), 'estado_invalido');
  v_c := public.admin_liberar_troca_senha(v_ana, 'pediu pelo whatsapp');
  perform teste.voltar();
  perform teste.ok(v_c ~ '^[0-9]{6}$', 'código de 6 dígitos');
  perform teste.ok((select count(*) from public.senha_codigo where perfil_id = v_ana and usado_em is null) = 1, 'um código ativo');
  perform teste.ok(not exists (select 1 from public.senha_codigo where encode(codigo_hash, 'escape') like '%' || v_c || '%'), 'código não fica em texto');
  perform teste.ok(exists (select 1 from public.log_auditoria where ator = v_adm and acao = 'troca_senha_liberada' and alvo_id = v_ana::text
                           and detalhes::text not like '%' || v_c || '%'), 'auditoria sem o código');

  -- Verificação (service_role; aqui como dono do banco): erro único para tudo que não bate.
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', '000000') is null or v_c = '000000', 'código errado');
  perform teste.ok(public.verificar_codigo_troca_senha('nao.existe.zz', v_c) is null, 'usuário inexistente');
  perform teste.ok(public.verificar_codigo_troca_senha('bob.ts', v_c) is null, 'código de outra pessoa');
  perform teste.ok(public.verificar_codigo_troca_senha('adm.ts', v_c) is null, 'admin não entra');
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', '12') is null, 'formato');
  perform teste.ok(public.verificar_codigo_troca_senha('ANA.TS', v_c) is null, 'usuário em maiúsculas');
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', v_c) = v_ana, 'código certo');

  -- Bloqueio na 5ª tentativa errada: depois disso nem o código certo vale.
  v_c2 := case when v_c = '111111' then '222222' else '111111' end;
  update public.senha_codigo set tentativas = 0 where perfil_id = v_ana;
  for i in 1..5 loop perform public.verificar_codigo_troca_senha('ana.ts', v_c2); end loop;
  perform teste.ok((select tentativas from public.senha_codigo where perfil_id = v_ana) = 5, 'cinco tentativas contadas');
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', v_c) is null, 'bloqueado depois de 5 erros');

  -- Novo código substitui o bloqueado; vence em 30 min; conta suspensa depois não usa.
  perform teste.como(v_adm, 'aal2');
  v_c := public.admin_liberar_troca_senha(v_ana, 'segunda tentativa');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.senha_codigo where perfil_id = v_ana and usado_em is null) = 1, 'o novo substitui o antigo');
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', v_c) = v_ana, 'novo código vale');
  update public.senha_codigo set expira_em = now() - interval '1 second' where perfil_id = v_ana and usado_em is null;
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', v_c) is null, 'vencido não vale');
  perform teste.como(v_adm, 'aal2');
  v_c := public.admin_liberar_troca_senha(v_ana, 'terceira tentativa');
  perform teste.voltar();

  -- Concluir: gasta o código, derruba sessões, audita sem dado pessoal.
  insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), v_ana, now(), now());
  perform public.concluir_troca_senha(v_ana);
  perform teste.ok(not exists (select 1 from auth.sessions where user_id = v_ana), 'sessões encerradas');
  perform teste.ok(public.verificar_codigo_troca_senha('ana.ts', v_c) is null, 'código de uso único');
  perform teste.ok(exists (select 1 from public.log_auditoria where ator = v_ana and acao = 'senha_redefinida_por_codigo'), 'auditoria da troca');

  -- Cascata: apagar a conta apaga os códigos.
  perform teste.como(v_adm, 'aal2');
  v_c := public.admin_liberar_troca_senha(v_bob, 'teste de cascata');
  perform teste.voltar();
  delete from auth.users where id = v_bob;
  perform teste.ok(not exists (select 1 from public.senha_codigo where perfil_id = v_bob), 'cascata ao apagar a conta');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
