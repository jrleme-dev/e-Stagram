-- Testes SQL das mensagens diretas e do bloqueio (ticket 48a). Transação revertida; termina com TESTES_OK_REVERTIDO.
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
  v_ana uuid; v_bob uuid; v_cai uuid; v_dan uuid; v_adm uuid; v_eva uuid;
  v_c uuid; v_c2 uuid; v_m1 bigint; v_m2 bigint; v_m3 bigint; v_k uuid; v_n integer; v_i integer; v_txt text; r record;
  v_enum_ok boolean; v_inst uuid; v_post uuid; v_rec uuid;
begin
  v_ana := teste.membro('ana.t48@teste.invalid', 'ana.t48');
  v_bob := teste.membro('bob.t48@teste.invalid', 'bob.t48');
  v_cai := teste.membro('cai.t48@teste.invalid', 'cai.t48');
  v_dan := teste.membro('dan.t48@teste.invalid', 'dan.t48');
  v_eva := teste.membro('eva.t48@teste.invalid', 'eva.t48');
  v_adm := teste.membro('adm.t48@teste.invalid', 'adm.t48');
  update public.perfil set papel = 'admin' where id = v_adm;
  perform teste.seg(v_ana, v_bob); perform teste.seg(v_bob, v_ana);   -- mútuos
  perform teste.seg(v_ana, v_cai);                                    -- só ana segue cai
  perform teste.seg(v_ana, v_dan); perform teste.seg(v_dan, v_ana);   -- mútuos, mas dan será suspenso
  update public.perfil set status = 'suspenso' where id = v_dan;

  -- 1) Tabelas fechadas e funções negadas ao anônimo.
  perform teste.como_anonimo();
  perform teste.erro('select * from public.mensagem', 'permission denied');
  perform teste.erro('select * from public.conversa', 'permission denied');
  perform teste.erro('select * from public.bloqueio', 'permission denied');
  perform teste.erro('select * from public.mensagem_recorte', 'permission denied');
  perform teste.erro('select public.iniciar_conversa(gen_random_uuid())', 'permission denied');
  perform teste.erro('select public.mensagens_nao_lidas()', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from public.mensagem', 'permission denied');
  perform teste.erro('select * from public.conversa_participante', 'permission denied');
  perform teste.erro('select * from public.mensagem_preferencia', 'permission denied');
  perform teste.erro($$insert into public.mensagem (id_cliente, conversa_id, texto) values (gen_random_uuid(), gen_random_uuid(), 'x')$$, 'permission denied');
  perform teste.erro('select * from private.sao_mutuos(gen_random_uuid(), gen_random_uuid())', 'permission denied');
  perform teste.voltar();

  -- 2) Iniciar conversa: só mútuos; resposta única para o resto.
  perform teste.como(v_ana);
  v_c := public.iniciar_conversa(v_bob);
  perform teste.ok(v_c is not null and public.iniciar_conversa(v_bob) = v_c, 'mesma conversa ao repetir');
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_cai), 'conversa_indisponivel');          -- não é mútua
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_dan), 'conversa_indisponivel');          -- suspenso
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_ana), 'conversa_indisponivel');          -- si mesma
  perform teste.erro('select public.iniciar_conversa(gen_random_uuid())', 'conversa_indisponivel');          -- não existe
  perform teste.erro('select public.iniciar_conversa(null)', 'conversa_indisponivel');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(public.iniciar_conversa(v_ana) = v_c, 'bob chega à mesma conversa');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.conversa where tipo = 'direta' and id = v_c) = 1, 'uma só conversa do par');
  perform teste.ok((select count(*) from public.conversa_participante where conversa_id = v_c) = 2, 'dois participantes');

  -- 3) Enviar: validação, idempotência, IDOR.
  perform teste.como(v_ana);
  v_k := gen_random_uuid();
  v_m1 := public.enviar_mensagem(v_c, v_k, '  Oi, Bob!  ');
  perform teste.ok(public.enviar_mensagem(v_c, v_k, 'Oi, Bob!') = v_m1, 'repetir o envio não duplica');
  perform teste.ok((select texto from public.listar_mensagens(v_c) where id = v_m1) = 'Oi, Bob!', 'texto aparado');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, '   '), 'texto_invalido');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, repeat('a', 1001)), 'texto_invalido');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, 'a' || chr(7) || 'b'), 'texto_invalido');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L, 999999999)', v_c, 'resp'), 'mensagem_invalida');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', gen_random_uuid(), 'x'), 'conversa_indisponivel');
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), repeat('é', 1000));
  perform teste.ok(length((select texto from public.listar_mensagens(v_c) where id = v_m2)) = 1000, '1000 caracteres cabem');
  perform teste.voltar();

  -- Quem não é da conversa não lê, não escreve, não marca, não silencia (IDOR).
  perform teste.como(v_cai);
  perform teste.erro(format('select * from public.listar_mensagens(%L)', v_c), 'conversa_indisponivel');
  perform teste.erro(format('select * from public.estado_conversa(%L)', v_c), 'conversa_indisponivel');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, 'intruso'), 'conversa_indisponivel');
  perform teste.erro(format('select public.marcar_lida(%L, 999999)', v_c), 'conversa_indisponivel');
  perform teste.erro(format('select public.silenciar_conversa(%L, true)', v_c), 'conversa_indisponivel');
  perform teste.erro(format('select public.ocultar_conversa(%L)', v_c), 'conversa_indisponivel');
  perform teste.erro(format('select public.denunciar_mensagem(%s, %L)', v_m1, 'spam'), 'alvo_nao_encontrado');
  perform teste.ok(not exists (select 1 from public.listar_conversas()), 'intruso não vê conversa alheia');
  perform teste.voltar();

  -- 4) Bob recebe: contador, lista, resumo.
  perform teste.como(v_bob);
  perform teste.ok(public.mensagens_nao_lidas() = 2, 'bob tem 2 não lidas');
  select * into r from public.listar_conversas();
  perform teste.ok(r.conversa_id = v_c and r.nao_lidas = 2 and r.outro_usuario = 'ana.t48' and r.pode_enviar and not r.ultima_minha, 'lista de conversas do bob');
  perform teste.ok((select count(*) from public.listar_mensagens(v_c)) = 2, 'bob lê as 2 mensagens');
  perform teste.erro(format('select public.editar_mensagem(%s, %L)', v_m1, 'alterada pelo bob'), 'mensagem_nao_editavel');
  perform public.apagar_mensagem(v_m1);   -- não é dele: sem efeito
  perform teste.voltar();
  perform teste.ok((select removida_em from public.mensagem where id = v_m1) is null, 'bob não apaga mensagem alheia');

  -- Confirmação de leitura ("visto") respeita as duas preferências.
  perform teste.como(v_ana);
  perform teste.ok((select outro_lido_ate from public.estado_conversa(v_c)) = 0, 'ainda não lido');
  perform teste.voltar();
  perform teste.como(v_bob);
  select max(id) into v_m2 from public.listar_mensagens(v_c);
  perform public.marcar_lida(v_c, v_m2);
  perform teste.ok(public.mensagens_nao_lidas() = 0, 'lido zera o contador');
  perform public.marcar_lida(v_c, v_m2 + 1000);  -- acima do máximo: limitado ao último id real
  perform teste.voltar();
  perform teste.ok((select lido_ate from public.conversa_participante where conversa_id = v_c and perfil_id = v_bob) = v_m2, 'lido_ate limitado ao último id');
  perform teste.como(v_ana);
  perform teste.ok((select outro_lido_ate from public.estado_conversa(v_c)) = v_m2, 'ana vê o visto');
  perform public.definir_confirmar_leitura(false);
  perform teste.ok((select outro_lido_ate from public.estado_conversa(v_c)) is null and public.minha_config_mensagens() = false, 'quem desliga também não vê');
  perform public.definir_confirmar_leitura(true);
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.definir_confirmar_leitura(false);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select outro_lido_ate from public.estado_conversa(v_c)) is null, 'se o outro desliga, o visto some');
  perform teste.voltar();
  perform teste.como(v_bob); perform public.definir_confirmar_leitura(true); perform teste.voltar();

  -- 5) Resposta, edição (30 min), apagar para todos e consulta incremental.
  perform teste.como(v_bob);
  v_m3 := public.enviar_mensagem(v_c, gen_random_uuid(), 'Oi, Ana!', v_m1);
  perform teste.ok((select resposta_a from public.listar_mensagens(v_c) where id = v_m3) = v_m1, 'resposta guarda a mensagem citada');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.listar_mensagens(v_c, null, v_m2) where id = v_m3) = 1, 'consulta só do novo');
  perform teste.ok((select count(*) from public.listar_mensagens(v_c, null, v_m3)) = 0, 'nada novo depois do último');
  perform teste.voltar();
  update public.mensagem set atualizada_em = now() - interval '1 hour' where id = v_m1;   -- simula a passagem do tempo (como postgres)
  perform teste.como(v_ana);
  perform public.editar_mensagem(v_m1, 'Oi, Bob! (editado)');
  perform teste.ok((select count(*) from public.listar_mensagens(v_c, null, v_m3, now() - interval '10 minutes') where id = v_m1) = 1, 'edição aparece na consulta incremental');
  perform teste.ok((select editada_em from public.listar_mensagens(v_c) where id = v_m1) is not null, 'marca editada');
  perform teste.voltar();
  update public.mensagem set criada_em = now() - interval '31 minutes' where id = v_m1;
  perform teste.como(v_ana);
  perform teste.erro(format('select public.editar_mensagem(%s, %L)', v_m1, 'tarde demais'), 'mensagem_nao_editavel');
  perform public.apagar_mensagem(v_m1);
  perform public.apagar_mensagem(v_m1);   -- repetir é inofensivo
  perform teste.ok((select removida_em is not null and texto is null from public.listar_mensagens(v_c) where id = v_m1), 'apagada para todos, sem texto');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select resposta_removida from public.listar_mensagens(v_c) where id = v_m3), 'resposta a mensagem apagada sinaliza');
  perform teste.ok((select resposta_texto from public.listar_mensagens(v_c) where id = v_m3) is null, 'texto apagado não vaza na citação');
  perform teste.voltar();

  -- 6) Apagar conversa só para mim e silenciar.
  perform teste.como(v_bob);
  perform public.silenciar_conversa(v_c, true);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.enviar_mensagem(v_c, gen_random_uuid(), 'silenciada');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(public.mensagens_nao_lidas() = 0 and (select nao_lidas from public.listar_conversas()) = 1, 'silenciada não entra no contador do menu');
  perform public.silenciar_conversa(v_c, false);
  perform public.ocultar_conversa(v_c);
  perform teste.ok(not exists (select 1 from public.listar_conversas()), 'conversa oculta some da lista');
  perform teste.ok((select count(*) from public.listar_mensagens(v_c)) = 0, 'histórico oculto só para quem ocultou');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.listar_mensagens(v_c)) >= 3, 'a outra pessoa continua vendo tudo');
  perform public.enviar_mensagem(v_c, gen_random_uuid(), 'volta a aparecer');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.listar_mensagens(v_c)) = 1 and (select count(*) from public.listar_conversas()) = 1, 'só o novo reaparece');
  perform teste.voltar();

  -- 7) Limites no banco.
  perform teste.como(v_ana);
  v_n := 0;
  begin
    for v_i in 1..40 loop
      perform public.enviar_mensagem(v_c, gen_random_uuid(), 'rajada ' || v_i);
      v_n := v_n + 1;
    end loop;
  exception when others then
    if sqlerrm !~ 'limite_mensagens' then raise; end if;
  end;
  perform teste.ok(v_n < 40, 'limite de mensagens por minuto');
  perform teste.voltar();
  insert into public.conversa (tipo, criada_por) select 'grupo', v_eva from generate_series(1, 20);
  perform teste.seg(v_eva, v_bob); perform teste.seg(v_bob, v_eva);
  perform teste.como(v_eva);
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_bob), 'limite_conversas');
  perform teste.voltar();
  -- 200 conversas por pessoa
  insert into public.conversa (tipo) select 'grupo' from generate_series(1, 200);
  insert into public.conversa_participante (conversa_id, perfil_id)
  select c.id, v_cai from (select id from public.conversa where tipo = 'grupo' and par_menor is null order by id desc limit 200) c;
  perform teste.seg(v_cai, v_bob); perform teste.seg(v_bob, v_cai);
  perform teste.como(v_cai);
  perform teste.erro(format('select public.iniciar_conversa(%L)', v_bob), 'limite_conversas');
  perform teste.voltar();
  delete from public.conversa where tipo = 'grupo';
  delete from public.seguidor where seguidor_id = v_cai and seguido_id = v_bob;
  delete from public.seguidor where seguidor_id = v_bob and seguido_id = v_cai;
  delete from public.seguidor where seguidor_id = v_eva or seguido_id = v_eva;

  -- 8) Bloqueio.
  v_inst := gen_random_uuid();
  insert into public.instant (id, autor_id, arquivo_path) values (v_inst, v_ana, v_ana::text || '/' || v_inst::text || '.jpg');
  insert into public.instant_destinatario (instant_id, destinatario_id) values (v_inst, v_bob);
  perform teste.como(v_bob);
  perform teste.erro(format('select public.bloquear(%L)', v_bob), 'acao_invalida');
  perform teste.erro('select public.bloquear(gen_random_uuid())', 'acao_invalida');
  perform teste.erro(format('select public.bloquear(%L)', v_dan), 'acao_invalida');   -- suspenso
  perform public.bloquear(v_ana);
  perform public.bloquear(v_ana);   -- repetir é inofensivo
  perform teste.ok(exists (select 1 from public.listar_bloqueios() where usuario = 'ana.t48'), 'bob vê ana entre os bloqueados');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.seguidor where (seguidor_id = v_ana and seguido_id = v_bob) or (seguidor_id = v_bob and seguido_id = v_ana)), 'bloqueio rompe o seguimento dos dois lados');
  perform teste.ok(not exists (select 1 from public.instant_destinatario where instant_id = v_inst), 'Instants entre os dois somem');
  perform teste.como(v_ana);
  perform teste.ok(not exists (select 1 from public.listar_bloqueios()), 'quem foi bloqueado não vê nada');
  perform public.seguir(v_bob);   -- sem erro e sem efeito
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, 'oi?'), 'conversa_indisponivel');
  perform teste.ok(public.iniciar_conversa(v_bob) = v_c, 'histórico continua acessível');
  perform teste.ok(not (select pode_enviar from public.estado_conversa(v_c)), 'não pode enviar');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.seguidor where seguidor_id = v_ana and seguido_id = v_bob), 'seguir bloqueado não grava');
  perform teste.como(v_bob);
  perform teste.ok(not (select pode_enviar from public.estado_conversa(v_c)), 'quem bloqueou também não envia');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, 'oi'), 'conversa_indisponivel');
  perform teste.voltar();
  -- Menção: bloqueados não se marcam (sem aviso).
  v_post := gen_random_uuid();
  insert into public.post (id, autor_id, texto) values (v_post, v_ana, 'oi @bob.t48');
  perform private.registrar_mencoes(v_post, v_ana, 'oi @bob.t48');
  perform teste.ok(not exists (select 1 from public.post_mencao where post_id = v_post) and not exists (select 1 from public.notificacao where tipo = 'mencao' and post_id = v_post), 'menção a bloqueado não grava nem avisa');
  -- Desbloquear e voltar a ser mútuos restabelece o envio.
  perform teste.como(v_bob); perform public.desbloquear(v_ana); perform teste.voltar();
  perform teste.seg(v_ana, v_bob); perform teste.seg(v_bob, v_ana);
  perform teste.como(v_ana);
  perform public.enviar_mensagem(v_c, gen_random_uuid(), 'voltamos');
  perform teste.voltar();
  perform private.registrar_mencoes(v_post, v_ana, 'oi @bob.t48');
  perform teste.ok(exists (select 1 from public.post_mencao where post_id = v_post), 'depois de desbloquear, a menção funciona');

  -- 9) Deixar de seguir: histórico fica, envio não.
  delete from public.seguidor where seguidor_id = v_bob and seguido_id = v_ana;
  perform teste.como(v_ana);
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c, 'x'), 'conversa_indisponivel');
  perform teste.ok((select count(*) from public.listar_mensagens(v_c)) >= 3, 'histórico visível sem seguimento mútuo');
  perform teste.voltar();
  perform teste.seg(v_bob, v_ana);

  -- 10) Conta suspensa: não envia nem lê; a outra pessoa vê "indisponível".
  insert into public.conversa (tipo, par_menor, par_maior) values ('direta', least(v_ana, v_dan), greatest(v_ana, v_dan)) returning id into v_c2;
  insert into public.conversa_participante (conversa_id, perfil_id) values (v_c2, v_ana), (v_c2, v_dan);
  insert into public.mensagem (id_cliente, conversa_id, autor_id, texto) values (gen_random_uuid(), v_c2, v_dan, 'antes da suspensão');
  update public.conversa set ultima_mensagem_em = now() where id = v_c2;
  perform teste.como(v_ana);
  select * into r from public.listar_conversas() where conversa_id = v_c2;
  perform teste.ok(r.outro_indisponivel and r.outro_usuario is null and r.outro_nome is null and not r.pode_enviar, 'suspenso aparece como conta indisponível');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c2, 'oi'), 'conversa_indisponivel');
  perform teste.voltar();
  perform teste.como(v_dan);
  perform teste.erro('select * from public.listar_conversas()', 'sem_permissao');
  perform teste.erro(format('select public.enviar_mensagem(%L, gen_random_uuid(), %L)', v_c2, 'oi'), 'sem_permissao');
  perform teste.voltar();

  -- 11) Exclusão de conta: mensagens ficam para a outra pessoa, sem autor.
  delete from auth.users where id = v_dan;
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.listar_mensagens(v_c2)) = 1 and (select not minha from public.listar_mensagens(v_c2)), 'mensagens ficam sem autor');
  select * into r from public.listar_conversas() where conversa_id = v_c2;
  perform teste.ok(r.outro_indisponivel and r.outro_id is null, 'conta removida aparece como indisponível');
  perform teste.voltar();
  delete from auth.users where id = v_ana;   -- as duas contas apagadas: a conversa some
  perform teste.ok(not exists (select 1 from public.conversa where id = v_c2), 'conversa sem ninguém é apagada');
  perform teste.ok(not exists (select 1 from public.mensagem where conversa_id = v_c2), 'mensagens da conversa vazia somem');

  -- 12) Denúncia de mensagem (só roda se o valor novo do enum já estiver aplicado; senão é pulada).
  begin
    perform 'mensagem'::public.alvo_denuncia;
    v_enum_ok := true;
  exception when others then
    v_enum_ok := false;
  end;
  if v_enum_ok then
    perform teste.seg(v_bob, v_cai); perform teste.seg(v_cai, v_bob);
    perform teste.como(v_cai);
    v_c := public.iniciar_conversa(v_bob);
    perform public.enviar_mensagem(v_c, gen_random_uuid(), 'primeira');
    v_m1 := public.enviar_mensagem(v_c, gen_random_uuid(), 'ofensiva');
    perform teste.voltar();
    perform teste.como(v_bob);
    perform teste.erro(format('select public.denunciar_mensagem(%s, %L)', v_m1 - 1000000, 'assedio'), 'alvo_nao_encontrado');
    perform public.denunciar_mensagem(v_m1, 'assedio', 'ofensa');
    perform public.denunciar_mensagem(v_m1, 'assedio', 'ofensa');   -- repetir não duplica
    perform teste.voltar();
    perform teste.ok((select count(*) from public.mensagem_recorte where mensagem_id = v_m1) = 1, 'um recorte por denúncia aberta');
    perform teste.ok((select jsonb_array_length(mensagens) from public.mensagem_recorte where mensagem_id = v_m1) = 2, 'recorte com as mensagens da conversa');
    perform teste.ok((select retido_ate > now() + interval '29 days' from public.mensagem_recorte where mensagem_id = v_m1), 'retenção de 30 dias');
    perform teste.ok((select count(*) from public.denuncia where alvo_tipo::text = 'mensagem' and alvo_perfil_id = v_cai) = 1, 'denúncia na fila do admin');
    perform teste.como(v_cai);
    perform teste.erro(format('select public.denunciar_mensagem(%s, %L)', v_m1, 'spam'), 'alvo_nao_encontrado');   -- a própria mensagem
    perform teste.voltar();
  else
    raise notice 'PULADO: denúncia de mensagem (valor novo do enum ainda não disponível nesta transação)';
  end if;

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
