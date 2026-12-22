-- Testes SQL da lista de contatos mútuos para Nova conversa. Transação revertida; termina com TESTES_OK_REVERTIDO.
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


create function teste.seg(p_a uuid, p_b uuid) returns void language sql as $$
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b) on conflict do nothing;
$$;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cai uuid; v_dan uuid; v_eva uuid; v_fay uuid; v_gus uuid;
  v_n integer; v_i integer;
begin
  v_ana := teste.membro('ana.cm@teste.invalid', 'ana.cm');
  v_bob := teste.membro('bob.cm@teste.invalid', 'bob.cm');
  v_cai := teste.membro('cai.cm@teste.invalid', 'cai.cm');
  v_dan := teste.membro('dan.cm@teste.invalid', 'dan.cm');
  v_eva := teste.membro('eva.cm@teste.invalid', 'eva.cm');
  v_fay := teste.membro('fay.cm@teste.invalid', 'fay.cm');
  v_gus := teste.membro('gus.cm@teste.invalid', 'gus.cm');
  perform teste.seg(v_ana, v_bob); perform teste.seg(v_bob, v_ana);   -- mútuos
  perform teste.seg(v_ana, v_cai);                                    -- só ana segue cai
  perform teste.seg(v_dan, v_ana);                                    -- só dan segue ana
  perform teste.seg(v_ana, v_eva); perform teste.seg(v_eva, v_ana);   -- mútuos, mas eva será suspensa
  update public.perfil set status = 'suspenso' where id = v_eva;
  perform teste.seg(v_ana, v_fay); perform teste.seg(v_fay, v_ana);   -- mútuos, mas fay será bloqueada
  perform teste.seg(v_ana, v_gus); perform teste.seg(v_gus, v_ana);   -- mútuos

  -- Anônimo não executa.
  perform teste.como_anonimo();
  perform teste.erro('select * from public.listar_contatos_mutuos()', 'permission denied');
  perform teste.voltar();

  -- Ana vê bob e gus; não vê cai (não retribui), dan (só ele segue), eva (suspensa), nem a si mesma.
  perform teste.como(v_ana);
  perform public.bloquear(v_fay);
  select count(*) into v_n from public.listar_contatos_mutuos() where perfil_id in (v_bob, v_cai, v_dan, v_eva, v_fay, v_gus, v_ana);
  perform teste.ok(v_n = 2, 'só os mútuos ativos e sem bloqueio');
  perform teste.ok((select array_agg(perfil_id order by usuario) from public.listar_contatos_mutuos() where perfil_id in (v_bob, v_gus)) = array[v_bob, v_gus], 'bob e gus presentes');
  perform teste.ok(not exists (select 1 from public.listar_contatos_mutuos() where perfil_id = v_fay), 'bloqueada some');

  -- Busca por nome ou usuário, sem diferenciar maiúsculas; caracteres especiais não viram curinga.
  perform teste.ok((select count(*) from public.listar_contatos_mutuos('BOB')) = 1, 'busca por nome');
  perform teste.ok((select count(*) from public.listar_contatos_mutuos('gus.cm')) = 1, 'busca por usuário');
  perform teste.ok((select count(*) from public.listar_contatos_mutuos('%')) = 0, '% não é curinga');
  perform teste.ok((select count(*) from public.listar_contatos_mutuos('zzzz-nao-existe')) = 0, 'sem resultado');

  -- Limite: no máximo 100, mesmo pedindo mais; pelo menos 1.
  perform teste.ok((select count(*) from public.listar_contatos_mutuos(null, 100000)) <= 100, 'teto de 100');
  perform teste.ok((select count(*) from public.listar_contatos_mutuos(null, 0)) <= 1, 'mínimo 1');
  perform teste.voltar();

  -- Do outro lado: bob vê ana; a bloqueada (fay) não vê ana por causa do bloqueio.
  perform teste.como(v_bob);
  perform teste.ok(exists (select 1 from public.listar_contatos_mutuos() where perfil_id = v_ana), 'bob vê ana');
  perform teste.voltar();
  perform teste.como(v_fay);
  perform teste.ok(not exists (select 1 from public.listar_contatos_mutuos() where perfil_id = v_ana), 'quem foi bloqueado não vê quem bloqueou');
  perform teste.voltar();

  -- Quem não é mútuo não aparece para o outro lado (dan segue ana, ana não segue dan).
  perform teste.como(v_dan);
  perform teste.ok(not exists (select 1 from public.listar_contatos_mutuos() where perfil_id = v_ana), 'dan não tem mútuo com ana');
  perform teste.voltar();

  -- Suspenso não executa.
  perform teste.como(v_eva);
  perform teste.erro('select * from public.listar_contatos_mutuos()', 'sem_permissao');
  perform teste.voltar();

  -- Quem a lista devolve é sempre quem iniciar_conversa aceita.
  perform teste.como(v_ana);
  perform teste.ok(public.iniciar_conversa(v_bob) is not null, 'iniciar_conversa com contato da lista');
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_cai), 'conversa_indisponivel');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
