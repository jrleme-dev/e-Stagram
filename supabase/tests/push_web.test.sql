-- Testes SQL do push na web (fatia 9): assinaturas, preferências, preparação do envio e resultado. Transação revertida; imprime TESTES_OK.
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


create function teste.contar(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') t' into n;
  return n;
end $$;
grant execute on function teste.contar(text) to authenticated;

do $teste$
declare
  ana uuid; bia uuid; cai uuid;
  fcm1 text := 'https://fcm.googleapis.com/fcm/send/ana-aparelho-um-AAAAAAAAAAAAAAAAAAAAAAAA';
  p256 text := 'B' || repeat('A', 86);
  aut text := repeat('A', 22);
  v_chave text; v_prep jsonb; v_n integer; v_notif uuid; v_post uuid := gen_random_uuid(); v_ids uuid[];
  v_ok boolean;
begin
  ana := teste.membro('ana-push@teste.local', 'ana.push');
  bia := teste.membro('bia-push@teste.local', 'bia.push');
  cai := teste.membro('cai-push@teste.local', 'cai.push');

  -- ===== Anônimo: nada =====
  perform teste.como_anonimo();
  perform teste.erro('select public.push_chave_publica()', 'permission denied');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', fcm1, p256, aut), 'permission denied');
  perform teste.erro('select public.push_estado()', 'permission denied');
  perform teste.erro('select * from public.push_assinatura', 'permission denied');
  perform teste.voltar();

  -- ===== Membro: funções de serviço e tabelas fechadas =====
  perform teste.como(ana);
  perform teste.erro('select public.verificar_token_push(''x'')', 'permission denied');
  perform teste.erro('select * from public.vapid_obter()', 'permission denied');
  perform teste.erro('select public.vapid_gravar(repeat(''A'',87), repeat(''A'',43))', 'permission denied');
  perform teste.erro('select public.push_preparar(gen_random_uuid())', 'permission denied');
  perform teste.erro('select public.push_resultado(null, null, null)', 'permission denied');
  perform teste.erro('select * from public.push_assinatura', 'permission denied');
  perform teste.erro('select * from public.push_preferencia', 'permission denied');
  perform teste.erro(format('insert into public.push_assinatura (perfil_id, endpoint, p256dh, auth) values (%L, %L, %L, %L)', ana, fcm1, p256, aut), 'permission denied');

  -- Chave pública: membro lê; a privada não aparece em lugar nenhum acessível.
  v_chave := public.push_chave_publica();
  perform teste.ok(v_chave is not null and char_length(v_chave) between 86 and 88, 'membro lê a chave pública VAPID');

  -- ===== Registrar: formato e host =====
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', 'https://evil.example/fcm/send/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', p256, aut), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', 'http://fcm.googleapis.com/fcm/send/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', p256, aut), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', 'https://fcm.googleapis.com@evil.example/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', p256, aut), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', 'https://169.254.169.254/latest/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', p256, aut), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', fcm1, 'curta', aut), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', fcm1, p256, 'com espaço'), 'assinatura_invalida');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', null, p256, aut), 'assinatura_invalida');
  perform teste.erro('select public.push_registrar(null, null, null)', 'assinatura_invalida');

  perform public.push_registrar(fcm1, p256, aut, E'Mozilla/5.0\nX-Injetado: 1');
  perform teste.ok((public.push_estado(fcm1) ->> 'neste_aparelho')::boolean, 'aparelho registrado');
  perform teste.ok(not (public.push_estado('https://fcm.googleapis.com/fcm/send/outro-aparelho-AAAAAAAAAAAAAAAAAAAAAAAAAAAA') ->> 'neste_aparelho')::boolean, 'outro endpoint não é deste aparelho');
  perform teste.ok((public.push_estado() ->> 'aparelhos')::int = 1, 'um aparelho');
  perform teste.voltar();
  perform teste.ok((select agente from public.push_assinatura where endpoint = fcm1) = 'Mozilla/5.0X-Injetado: 1', 'caracteres de controle do agente removidos');

  -- ===== O aparelho muda de dono (outra pessoa entrou nele): quem saiu deixa de receber =====
  perform teste.como(bia);
  perform public.push_registrar(fcm1, p256, aut);
  perform teste.ok((public.push_estado(fcm1) ->> 'neste_aparelho')::boolean, 'a Bia agora tem o aparelho');
  perform teste.voltar();
  perform teste.como(ana);
  perform teste.ok(not (public.push_estado(fcm1) ->> 'neste_aparelho')::boolean, 'a Ana perdeu o aparelho');
  perform teste.ok((public.push_estado() ->> 'aparelhos')::int = 0, 'Ana sem aparelhos');

  -- ===== IDOR: não remove assinatura alheia =====
  perform public.push_remover(fcm1);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_assinatura where endpoint = fcm1 and perfil_id = bia) = 1, 'IDOR: a assinatura da Bia continua');
  perform teste.como(bia);
  perform public.push_remover(fcm1);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_assinatura where endpoint = fcm1) = 0, 'a dona remove a própria');

  -- ===== No máximo 5 aparelhos =====
  perform teste.como(cai);
  for i in 1..7 loop
    perform public.push_registrar('https://fcm.googleapis.com/fcm/send/cai-aparelho-' || i || '-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', p256, aut);
  end loop;
  perform teste.ok((public.push_estado() ->> 'aparelhos')::int = 5, 'no máximo 5 aparelhos por pessoa');
  perform teste.voltar();

  -- ===== Preferências =====
  perform teste.como(ana);
  perform teste.ok((public.push_estado() ->> 'curtida')::boolean, 'padrão: tudo ligado');
  perform teste.erro('select public.push_definir_preferencias(null, true, true, true, true)', 'preferencia_invalida');
  perform public.push_definir_preferencias(true, false, true, true, true);
  perform teste.ok(not (public.push_estado() ->> 'curtida')::boolean and (public.push_estado() ->> 'seguidor')::boolean, 'preferência salva');
  perform public.push_definir_preferencias(true, true, true, true, true);
  perform teste.voltar();

  -- ===== Suspenso: nada =====
  update public.perfil set status = 'suspenso' where id = cai;
  perform teste.como(cai);
  perform teste.erro('select public.push_chave_publica()', 'sem_permissao');
  perform teste.erro(format('select public.push_registrar(%L, %L, %L)', fcm1, p256, aut), 'sem_permissao');
  perform teste.erro('select public.push_estado()', 'sem_permissao');
  perform teste.erro('select public.push_definir_preferencias(true,true,true,true,true)', 'sem_permissao');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = cai;

  -- ===== Preparar o envio (service_role) =====
  -- Ana tem 1 aparelho; Bia a segue; Bia curte um post da Ana com texto sigiloso.
  perform teste.como(ana);
  perform public.push_registrar(fcm1, p256, aut);
  perform teste.voltar();
  insert into public.post (id, autor_id, texto) values (v_post, ana, 'SEGREDO-NO-POST');
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id) values (ana, 'curtida', bia, v_post) returning id into v_notif;

  perform set_config('role', 'service_role', true);
  v_prep := public.push_preparar(v_notif);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_prep is not null, 'curtida gera envio');
  perform teste.ok(v_prep ->> 'corpo' = (select nome from public.perfil where id = bia) || ' curtiu o seu post', 'texto só com quem fez o quê');
  perform teste.ok(v_prep ->> 'url' = '/post/' || v_post, 'caminho interno do post');
  perform teste.ok(position('SEGREDO' in v_prep::text) = 0, 'o conteúdo do post nunca vai no push');
  perform teste.ok(jsonb_array_length(v_prep -> 'assinaturas') = 1, 'uma assinatura');

  -- Preferência desligada, já lida, antiga, sem aparelho, destinatário suspenso, ator suspenso: não envia.
  perform teste.como(ana);
  perform public.push_definir_preferencias(true, false, true, true, true);
  perform teste.voltar();
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'curtida desligada nas preferências não envia');
  perform teste.como(ana);
  perform public.push_definir_preferencias(true, true, true, true, true);
  perform teste.voltar();

  update public.notificacao set lida_em = now() where id = v_notif;
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'notificação já lida não envia');
  update public.notificacao set lida_em = null, criado_em = now() - interval '1 hour' where id = v_notif;
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'notificação velha (reenvio forjado) não envia');
  update public.notificacao set criado_em = now() where id = v_notif;

  update public.perfil set status = 'suspenso' where id = ana;
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'destinatário suspenso não recebe');
  update public.perfil set status = 'ativo' where id = ana;
  update public.perfil set status = 'suspenso' where id = bia;
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'ator suspenso não aparece no push');
  update public.perfil set status = 'ativo' where id = bia;

  -- Tipos de moderação ou sem aparelho: nada. Seguidor e Instant têm texto próprio.
  insert into public.notificacao (destinatario_id, tipo, ator_id) values (ana, 'seguidor', bia) returning id into v_notif;
  perform set_config('role', 'service_role', true);
  v_prep := public.push_preparar(v_notif);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_prep ->> 'corpo' = (select nome from public.perfil where id = bia) || ' começou a seguir você' and v_prep ->> 'url' = '/u/bia.push', 'texto e caminho de novo seguidor');
  insert into public.notificacao (destinatario_id, tipo, ator_id) values (ana, 'instant', bia) returning id into v_notif;
  perform set_config('role', 'service_role', true);
  v_prep := public.push_preparar(v_notif);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_prep ->> 'corpo' = (select nome from public.perfil where id = bia) || ' enviou um Instant' and v_prep ->> 'url' = '/instants', 'texto do Instant sem prévia');
  insert into public.notificacao (destinatario_id, tipo, ator_id) values (bia, 'seguidor', ana) returning id into v_notif;
  perform set_config('role', 'service_role', true);
  v_ok := public.push_preparar(v_notif) is null;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok, 'quem não tem aparelho não gera envio');

  -- Teto de 30 pushes por hora por pessoa.
  v_n := 0;
  for i in 1..33 loop
    insert into public.notificacao (destinatario_id, tipo, ator_id) values (ana, 'seguidor', cai) returning id into v_notif;
    perform set_config('role', 'service_role', true);
    if public.push_preparar(v_notif) is not null then v_n := v_n + 1; end if;
    perform set_config('role', 'none', true);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_n <= 30 and v_n >= 26, 'teto de pushes por hora (30, descontados os já feitos acima): ' || v_n);

  -- ===== Resultado do envio =====
  select array_agg(id) into v_ids from public.push_assinatura where perfil_id = ana;
  perform set_config('role', 'service_role', true);
  perform public.push_resultado(v_ids, '{}', '{}');
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok((select ultimo_envio_em is not null from public.push_assinatura where id = v_ids[1]), 'sucesso registra o envio');
  for i in 1..5 loop
    perform set_config('role', 'service_role', true);
    perform public.push_resultado('{}', v_ids, '{}');
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '', true);
  end loop;
  perform teste.ok((select count(*) from public.push_assinatura where id = v_ids[1]) = 0, 'cinco falhas seguidas apagam a assinatura');
  perform teste.como(ana);
  perform public.push_registrar(fcm1, p256, aut);
  perform teste.voltar();
  select array_agg(id) into v_ids from public.push_assinatura where perfil_id = ana;
  perform set_config('role', 'service_role', true);
  perform public.push_resultado('{}', '{}', v_ids);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok((select count(*) from public.push_assinatura where perfil_id = ana) = 0, '404/410 do serviço apaga a assinatura');

  -- ===== Chaves e token (service_role): formato e imutabilidade =====
  perform set_config('role', 'service_role', true);
  v_ok := public.vapid_gravar(repeat('A', 87), repeat('A', 43));
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok = false, 'chave já existente nunca é sobrescrita');
  perform set_config('role', 'service_role', true);
  v_ok := public.verificar_token_push('token-errado-com-mais-de-trinta-e-dois-caracteres-xxxxx');
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_ok = false, 'token errado é recusado');
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
