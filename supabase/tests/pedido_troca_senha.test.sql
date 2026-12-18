-- Testes SQL do pedido de troca de senha e aviso ao admin (ticket 47). Transação revertida; termina com TESTES_OK_REVERTIDO.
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
  v_adm uuid; v_ana uuid; v_bob uuid; v_sus uuid; v_adm2 uuid; v_n bigint; v_c text; r record;
begin
  v_adm := teste.membro('adm.t47@teste.invalid', 'adm.t47');
  v_adm2 := teste.membro('adm2.t47@teste.invalid', 'adm2.t47');
  v_ana := teste.membro('ana.t47@teste.invalid', 'ana.t47');
  v_bob := teste.membro('bob.t47@teste.invalid', 'bob.t47');
  v_sus := teste.membro('sus.t47@teste.invalid', 'sus.t47');
  update public.perfil set papel = 'admin' where id in (v_adm, v_adm2);
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Tabela fechada para todos; fila só para admin com 2FA.
  perform teste.como_anonimo();
  perform teste.erro('select * from public.senha_pedido', 'permission denied');
  perform teste.erro('select * from public.admin_pedidos_senha()', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro('select * from public.senha_pedido', 'permission denied');
  perform teste.erro('select * from public.admin_pedidos_senha()', 'sem_permissao');
  perform teste.como(v_adm, 'aal1');
  perform teste.erro('select * from public.admin_pedidos_senha()', 'sem_permissao');
  perform teste.voltar();

  -- Anônimo pede; resposta sempre igual (nada devolve), mesmo para usuário inexistente, admin, suspenso ou formato ruim.
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('ana.t47');
  perform public.solicitar_troca_senha('nao.existe.t47');
  perform public.solicitar_troca_senha('adm.t47');
  perform public.solicitar_troca_senha('sus.t47');
  perform public.solicitar_troca_senha('ANA.T47; drop table x');
  perform public.solicitar_troca_senha(null);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.senha_pedido where perfil_id = v_ana and atendido_em is null) = 1, 'pedido da ana aberto');
  perform teste.ok(not exists (select 1 from public.senha_pedido where perfil_id in (v_adm, v_sus)), 'admin e suspenso não geram pedido');

  -- Cada admin ativo é avisado (tipo moderacao com autor = quem pediu); o membro comum não.
  perform teste.ok((select count(*) from public.notificacao where tipo = 'moderacao' and ator_id = v_ana and destinatario_id in (v_adm, v_adm2)) = 2, 'os dois admins avisados');
  perform teste.ok(not exists (select 1 from public.notificacao where ator_id = v_ana and destinatario_id in (v_bob, v_ana, v_sus)), 'só admin recebe');

  -- Pedido repetido não duplica pedido nem aviso.
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('ana.t47');
  perform public.solicitar_troca_senha('ana.t47');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.senha_pedido where perfil_id = v_ana) = 1, 'sem pedido duplicado');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'moderacao' and ator_id = v_ana and destinatario_id = v_adm) = 1, 'sem aviso duplicado');

  -- Fila do admin com 2FA mostra a ana (e só dados mínimos); outro membro não aparece.
  perform teste.como(v_adm, 'aal2');
  perform teste.ok(exists (select 1 from public.admin_pedidos_senha() where perfil_id = v_ana and usuario = 'ana.t47'), 'ana na fila');
  perform teste.ok(not exists (select 1 from public.admin_pedidos_senha() where perfil_id = v_bob), 'bob fora da fila');
  -- Liberar o código atende o pedido.
  v_c := public.admin_liberar_troca_senha(v_ana, 'pediu pelo app');
  perform teste.ok(not exists (select 1 from public.admin_pedidos_senha() where perfil_id = v_ana), 'pedido atendido sai da fila');
  perform teste.voltar();
  perform teste.ok((select atendido_em from public.senha_pedido where perfil_id = v_ana) is not null, 'atendido_em preenchido');

  -- Depois de atendido, a pessoa pode pedir de novo (novo pedido, novo aviso).
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('ana.t47');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.senha_pedido where perfil_id = v_ana) = 2, 'novo pedido depois de atendido');

  -- Teto por origem (10 por hora): a 11ª da mesma origem é ignorada; outra origem passa.
  insert into public.senha_pedido (perfil_id, criado_em, atendido_em, origem)
  select v_sus, now() - interval '5 minutes', now(), '203.0.113.7' from generate_series(1, 10);
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.7"}', true);
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('bob.t47');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.senha_pedido where perfil_id = v_bob), 'origem acima do teto é ignorada');
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.8"}', true);
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('bob.t47');
  perform teste.voltar();
  perform teste.ok(exists (select 1 from public.senha_pedido where perfil_id = v_bob and atendido_em is null and origem = '203.0.113.8'), 'outra origem passa');
  update public.senha_pedido set atendido_em = now() where perfil_id = v_bob;

  -- Teto total (40 por hora): acima disso o pedido é ignorado em silêncio, sem erro.
  insert into public.senha_pedido (perfil_id, criado_em, atendido_em, origem)
  select v_sus, now() - interval '5 minutes', now(), null from generate_series(1, 45);
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.9"}', true);
  perform teste.como_anonimo();
  perform public.solicitar_troca_senha('bob.t47');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.senha_pedido where perfil_id = v_bob and atendido_em is null), 'teto total ignora o excedente');

  -- Cascata: apagar a conta apaga os pedidos.
  delete from auth.users where id = v_ana;
  perform teste.ok(not exists (select 1 from public.senha_pedido where perfil_id = v_ana), 'cascata ao apagar a conta');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
