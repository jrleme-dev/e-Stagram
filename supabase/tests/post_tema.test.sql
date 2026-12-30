-- Testes SQL: posts com tema (ticket 68b). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Cobre também a 68e. Na produção, rode só assim: a migration 20261230100000_enquete_com_tema.sql (se ainda não aplicada) e este arquivo juntos, na mesma transação, e depois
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
create function teste.mutuos(p_a uuid, p_b uuid) returns void language plpgsql as $$
begin
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
end $$;
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cris uuid; v_sus uuid; v_dani uuid;
  v_p1 uuid := gen_random_uuid(); v_p2 uuid := gen_random_uuid(); v_p3 uuid := gen_random_uuid(); v_p4 uuid := gen_random_uuid();
  v_q1 uuid := gen_random_uuid(); v_q2 uuid := gen_random_uuid(); v_q3 uuid := gen_random_uuid(); v_q4 uuid := gen_random_uuid();
  v_q5 uuid := gen_random_uuid(); v_q6 uuid := gen_random_uuid();
  v_e uuid := gen_random_uuid(); v_n integer; v_t text; v_ts text[]; v_linha record;
begin
  v_ana := teste.membro('ana.tm@teste.invalid', 'ana.tm');
  v_bob := teste.membro('bob.tm@teste.invalid', 'bob.tm');
  v_cris := teste.membro('cris.tm@teste.invalid', 'cris.tm');
  v_sus := teste.membro('sus.tm@teste.invalid', 'sus.tm');
  v_dani := teste.membro('dani.tm@teste.invalid', 'dani.tm');

  -- Anônimo não publica nem edita com tema; funções fechadas.
  perform teste.como_anonimo();
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'x', '[]', 'corrida'), 'sem_permissao|permission denied');
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_p1, 'x', 'corrida'), 'sem_permissao|permission denied');
  perform teste.voltar();
  perform teste.ok(not has_function_privilege('anon', 'public.publicar_post(uuid, text, jsonb, text)', 'execute'), 'anon sem execute em publicar_post');
  perform teste.ok(not has_function_privilege('anon', 'public.editar_post(uuid, text, text, boolean)', 'execute'), 'anon sem execute em editar_post');
  perform teste.ok(not has_function_privilege('anon', 'public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer)', 'execute'), 'anon sem execute em feed_posts');
  perform teste.ok(not has_function_privilege('authenticated', 'private.registrar_uso_tema(uuid, uuid, text)', 'execute'), 'authenticated sem execute em registrar_uso_tema');

  -- Publicar com tema: grava, aparece no feed (Geral, perfil e detalhe) para outro membro; sem tema fica nulo.
  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Corrida de sábado', '[]'::jsonb, 'corrida');
  perform public.publicar_post(v_p2, 'Post comum');
  perform public.publicar_post(v_p3, 'Tema em branco', '[]'::jsonb, '   ');
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_p1) = 'corrida', 'tema gravado');
  perform teste.ok((select tema from public.post where id = v_p2) is null, 'sem tema fica nulo');
  perform teste.ok((select tema from public.post where id = v_p3) is null, 'tema em branco vira nulo');
  perform teste.como(v_bob);
  perform teste.ok((select tema from public.feed_posts('geral', null, null, null, null, 50) where id = v_p1) = 'corrida', 'feed geral traz o tema');
  perform teste.ok((select tema from public.feed_posts('perfil', v_ana, null, null, null, 50) where id = v_p1) = 'corrida', 'perfil traz o tema');
  perform teste.ok((select tema from public.feed_posts('detalhe', null, v_p1, null, null, 1)) = 'corrida', 'detalhe traz o tema');
  perform teste.ok((select tema from public.feed_posts('geral', null, null, null, null, 50) where id = v_p2) is null, 'post comum sem tema no feed');
  perform teste.voltar();

  -- Tema fora da lista (inclusive tentativa de injeção) é recusado.
  perform teste.como(v_bob);
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'x', '[]', 'hacker'), 'tema_invalido');
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'x', '[]', 'corrida'' or ''1''=''1'), 'tema_invalido');
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'x', '[]', 'CORRIDA'), 'tema_invalido');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_tema_uso where perfil_id = v_bob) = 0, 'recusa não consome cota');

  -- Cliente não altera o tema direto na tabela nem lê/grava o registro de uso.
  perform teste.como(v_ana);
  perform teste.erro(format('update public.post set tema = %L where id = %L', 'musica', v_p2), 'permission denied');
  perform teste.erro('select * from public.post_tema_uso', 'permission denied');
  perform teste.erro(format('insert into public.post_tema_uso (perfil_id, post_id, tema) values (%L, %L, %L)', v_ana, v_p2, 'cafe'), 'permission denied');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro('select * from public.post_tema_uso', 'permission denied');
  perform teste.voltar();

  -- Evento e Agenda nunca têm tema (restrição da tabela, antes mesmo da chave estrangeira).
  perform teste.erro(format('insert into public.post (id, autor_id, texto, tema, evento_id) values (%L, %L, %L, %L, %L)', gen_random_uuid(), v_ana, '', 'cafe', v_e), 'post_tema_so_post_comum');
  perform teste.erro(format('insert into public.post (id, autor_id, texto, tema, agenda_id) values (%L, %L, %L, %L, %L)', gen_random_uuid(), v_ana, '', 'cafe', v_e), 'post_tema_so_post_comum');
  perform teste.erro(format('insert into public.post (id, autor_id, texto, tema) values (%L, %L, %L, %L)', gen_random_uuid(), v_ana, 'x', 'inexistente'), 'post_tema_valido');

  -- Enquete (68e): aceita tema na criação e na edição, com a mesma lista fixa e o mesmo teto; cliente antigo (4 argumentos) cria sem tema.
  perform teste.ok(not has_function_privilege('anon', 'public.publicar_post_com_enquete(uuid, text, text[], integer, text)', 'execute'), 'anon sem execute em publicar_post_com_enquete');
  perform teste.ok(to_regprocedure('public.publicar_post_com_enquete(uuid, text, text[], integer)') is null, 'versão antiga da função não sobrou');
  perform teste.como(v_cris);
  perform public.publicar_post_com_enquete(v_q1, 'Qual dia?', array['seg', 'ter'], 60);
  perform public.publicar_post_com_enquete(v_q5, 'Qual sabor?', array['doce', 'salgado'], 60, 'cafe');
  perform teste.erro(format('select public.publicar_post_com_enquete(%L, %L, array[%L, %L], 60, %L)', gen_random_uuid(), 'x', 'a', 'b', 'hacker'), 'tema_invalido');
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_q1) is null, 'enquete sem tema');
  perform teste.ok((select tema from public.post where id = v_q5) = 'cafe', 'enquete criada com tema');
  perform teste.ok((select count(*) from public.enquete_opcao where post_id = v_q5) = 2, 'enquete com tema tem as opções');
  perform teste.ok((select count(*) from public.post_tema_uso where perfil_id = v_cris) = 1, 'enquete com tema consome uma aplicação; sem tema e recusada, nenhuma');
  perform teste.como(v_bob);
  perform teste.ok((select tema from public.feed_posts('geral', null, null, null, null, 50) where id = v_q5) = 'cafe', 'feed traz o tema da enquete');
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_q1, 'Qual dia?', 'corrida'), 'post_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform public.editar_post(v_q1, 'Qual dia?', 'corrida', true);
  perform public.editar_post(v_q5, 'Qual sabor?', 'musica', true);
  perform teste.erro(format('select public.publicar_post_com_enquete(%L, %L, array[%L, %L], 60, %L)', v_q6, 'Quarta', 'a', 'b', 'viagem'), 'limite_temas');
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_q1) = 'corrida', 'tema aplicado na edição da enquete');
  perform teste.ok(not exists (select 1 from public.post where id = v_q6) and not exists (select 1 from public.enquete where post_id = v_q6), 'enquete recusada pelo teto não deixa nada');

  -- Editar: outro membro não mexe; o autor troca, mantém e tira. Cliente antigo (2 argumentos) não mexe no tema.
  perform teste.como(v_bob);
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_p1, 'Corrida de sábado', 'futebol'), 'post_nao_encontrado');
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_p1) = 'corrida', 'outro membro não troca o tema');
  perform teste.como(v_ana);
  perform public.editar_post(v_p1, 'Corrida de sábado, 7h');
  perform teste.ok((select tema from public.post where id = v_p1) = 'corrida', 'editar sem pedir mudança de tema mantém o tema');
  perform teste.ok((select editado_em is not null from public.post where id = v_p1), 'texto editado marca editado_em');
  perform public.editar_post(v_p1, 'Corrida de sábado, 7h', 'corrida', true);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_tema_uso where perfil_id = v_ana) = 1, 'repetir o mesmo tema não conta de novo');
  perform teste.como(v_ana);
  perform public.editar_post(v_p1, 'Corrida de sábado, 7h', 'natacao', true);
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_p1) = 'natacao', 'troca de tema');
  perform teste.ok((select count(*) from public.post_tema_uso where perfil_id = v_ana) = 2, 'trocar conta uma aplicação');
  perform teste.como(v_ana);
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_p1, 'Corrida de sábado, 7h', 'xyz'), 'tema_invalido');
  perform public.editar_post(v_p1, 'Corrida de sábado, 7h', null, true);
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_p1) is null, 'tirar o tema');
  perform teste.ok((select count(*) from public.post_tema_uso where perfil_id = v_ana) = 2, 'tirar o tema não conta');

  -- Teto: 3 aplicações em 24 h por pessoa (Ana já tem 2). A 3ª passa, a 4ª não; apagar o post não devolve a cota.
  perform teste.como(v_ana);
  perform public.editar_post(v_p2, 'Post comum', 'cafe', true);
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'quarto', '[]', 'musica'), 'limite_temas');
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_p3, 'Tema em branco', 'musica'), 'limite_temas');
  perform public.publicar_post(gen_random_uuid(), 'sem tema continua livre');
  perform public.remover_post(v_p2);
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'depois de apagar', '[]', 'viagem'), 'limite_temas');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post where autor_id = v_ana and texto = 'quarto') = 0, 'post recusado pelo teto não é criado');
  perform teste.ok((select tema from public.post where id = v_p3) is null, 'edição recusada pelo teto não muda o tema');

  -- O teto é por pessoa; passadas 24 h a cota volta (envelhece o registro como dono).
  perform teste.como(v_dani);
  perform public.publicar_post(v_q2, 'Dani 1', '[]'::jsonb, 'musica');
  perform teste.voltar();
  update public.post_tema_uso set criado_em = now() - interval '25 hours' where perfil_id = v_ana;
  perform teste.como(v_ana);
  perform public.publicar_post(v_q3, 'Ana de novo', '[]'::jsonb, 'viagem');
  perform teste.voltar();
  perform teste.ok((select tema from public.post where id = v_q3) = 'viagem', 'cota volta depois de 24 h');
  update public.post_tema_uso set criado_em = now() - interval '3 days' where perfil_id = v_ana and post_id = v_p1;
  perform teste.como(v_ana);
  perform public.publicar_post(v_q4, 'Ana limpa', '[]'::jsonb, 'cafe');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.post_tema_uso where perfil_id = v_ana and criado_em < now() - interval '2 days'), 'registros com mais de 2 dias são descartados');

  -- Janela de 30 min vale para trocar o tema.
  update public.post set criado_em = now() - interval '31 minutes' where id = v_q2;
  perform teste.como(v_dani);
  perform teste.erro(format('select public.editar_post(%L, %L, %L, true)', v_q2, 'Dani 1', 'cafe'), 'janela_expirada');
  perform teste.voltar();

  -- Suspenso não aplica tema.
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.como(v_sus);
  perform teste.erro(format('select public.publicar_post(%L, %L, %L::jsonb, %L)', gen_random_uuid(), 'x', '[]', 'corrida'), 'sem_permissao');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
