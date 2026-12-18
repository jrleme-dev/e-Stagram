-- Testes SQL do push das mensagens (ticket 48d). Requer a migration 20261218170000 aplicada. Transação revertida; termina com TESTES_OK_REVERTIDO.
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
  v_ana uuid; v_bob uuid; v_cai uuid; v_c uuid; v_m bigint; v_m2 bigint; v_p jsonb; v_est jsonb; v_i integer;
begin
  v_ana := teste.membro('ana.t48d@teste.invalid', 'ana.t48d');
  v_bob := teste.membro('bob.t48d@teste.invalid', 'bob.t48d');
  v_cai := teste.membro('cai.t48d@teste.invalid', 'cai.t48d');
  perform teste.seg(v_ana, v_bob); perform teste.seg(v_bob, v_ana);
  perform teste.seg(v_ana, v_cai); perform teste.seg(v_cai, v_ana);
  -- Bob tem um aparelho Android (token fictício; nada é enviado: a transação é revertida e o pg_net só envia no commit).
  insert into public.push_aparelho (perfil_id, token) values (v_bob, 'teste-' || repeat('a', 90));

  -- 1) Privilégios: ninguém além do service_role prepara push.
  perform teste.como(v_ana);
  perform teste.erro('select public.push_preparar_mensagem(1)', 'permission denied');
  perform teste.erro('select private.mensagem_push()', 'permission denied');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro('select public.push_preparar_mensagem(1)', 'permission denied');
  perform teste.erro($$select public.push_definir_preferencias(true, true, true, true, true, true)$$, 'permission denied');
  perform teste.voltar();

  -- 2) Mensagem de ana para bob: push preparado só com nome, sem conteúdo, com a tag e o caminho da conversa.
  perform teste.como(v_ana);
  v_c := public.iniciar_conversa(v_bob);
  v_m := public.enviar_mensagem(v_c, gen_random_uuid(), 'segredo da conversa');
  perform teste.voltar();
  v_p := public.push_preparar_mensagem(v_m);
  perform teste.ok(v_p is not null, 'push preparado para quem tem aparelho');
  perform teste.ok(v_p->>'corpo' = 'Ana.t48d enviou uma mensagem', 'corpo sem o texto da mensagem: ' || (v_p->>'corpo'));
  perform teste.ok(position('segredo' in v_p::text) = 0, 'o conteúdo nunca vai no payload');
  perform teste.ok(v_p->>'url' = '/mensagens/' || v_c and v_p->>'tag' = 'mensagem:' || v_c, 'url e tag da conversa');
  perform teste.ok(jsonb_array_length(v_p->'android') = 1 and jsonb_array_length(v_p->'assinaturas') = 0, 'só os aparelhos do destinatário');

  -- 3) Sem aparelho, id inexistente, mensagem apagada: nada a enviar.
  perform teste.ok(public.push_preparar_mensagem(v_m - 1000000) is null, 'mensagem inexistente');
  perform teste.como(v_bob);
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), 'resposta do bob');
  perform teste.voltar();
  perform teste.ok(public.push_preparar_mensagem(v_m2) is null, 'ana não tem aparelho: nada a enviar');
  perform teste.como(v_ana);
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), 'apagada logo');
  perform public.apagar_mensagem(v_m2);
  perform teste.voltar();
  perform teste.ok(public.push_preparar_mensagem(v_m2) is null, 'mensagem apagada não gera push');

  -- 4) Silenciar a conversa, preferência desligada e bloqueio cortam o push.
  perform teste.como(v_bob);
  perform public.silenciar_conversa(v_c, true);
  perform teste.voltar();
  perform teste.como(v_ana);
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), 'com bob silenciado');
  perform teste.voltar();
  perform teste.ok(public.push_preparar_mensagem(v_m2) is null, 'conversa silenciada');
  perform teste.como(v_bob);
  perform public.silenciar_conversa(v_c, false);
  perform public.push_definir_preferencias(true, true, true, true, true, false);
  v_est := public.push_estado(null);
  perform teste.ok((v_est->>'mensagem')::boolean = false and (v_est->>'mencao')::boolean = true, 'preferência salva e lida');
  perform teste.voltar();
  perform teste.ok(public.push_preparar_mensagem(v_m2) is null, 'preferência de mensagens desligada');
  perform teste.como(v_bob);
  perform public.push_definir_preferencias(true, true, true, true, true, true);
  perform teste.voltar();
  v_p := public.push_preparar_mensagem(v_m2);
  perform teste.ok(v_p is not null, 'volta a enviar com a preferência ligada');
  perform teste.como(v_bob);
  perform public.bloquear(v_ana);
  perform teste.voltar();
  perform teste.ok(public.push_preparar_mensagem(v_m2) is null, 'bloqueio corta o push');

  -- 5) Conversa não direta ou sem relação: sem destinatário, nada a enviar (e o gatilho nunca atrapalha o envio).
  perform teste.como(v_ana);
  v_c := public.iniciar_conversa(v_cai);
  perform teste.ok(public.enviar_mensagem(v_c, gen_random_uuid(), 'oi cai') > 0, 'envio funciona mesmo sem aparelhos');
  perform teste.voltar();

  -- 6) Teto de 30 por hora por destinatário (compartilhado com os outros avisos).
  insert into public.push_aparelho (perfil_id, token) values (v_cai, 'teste-' || repeat('b', 90));
  for v_i in 1..32 loop
    -- Insere direto (como dono do banco) para não esbarrar no limite de 30 mensagens por minuto de quem envia.
    insert into public.mensagem (id_cliente, conversa_id, autor_id, texto) values (gen_random_uuid(), v_c, v_ana, 'msg ' || v_i) returning id into v_m;
    v_p := public.push_preparar_mensagem(v_m);
    if v_i > 30 then perform teste.ok(v_p is null, 'acima de 30 pushes por hora não envia'); end if;
  end loop;

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
