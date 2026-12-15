-- Testes SQL da fatia 4 (curtidas, comentários, notificações, limites, diretório, seguidores). Rode em transação revertida:
-- cole o arquivo inteiro no SQL Editor ou via MCP; termina com rollback e imprime TESTES_OK.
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

-- Cria um membro por convite direto no banco (não depende do admin real).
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
  v_ana uuid; v_bob uuid; v_cris uuid; v_dan uuid; v_eve uuid;
  v_p1 uuid := gen_random_uuid(); v_p2 uuid := gen_random_uuid(); v_p3 uuid := gen_random_uuid();
  v_c1 uuid := gen_random_uuid(); v_c2 uuid := gen_random_uuid(); v_c3 uuid := gen_random_uuid();
  v_n bigint; v_i integer; v_cur_em timestamptz; v_cur_id uuid; v_nome text;
begin
  v_ana := teste.membro('ana.i@teste.invalid', 'ana.int');
  v_bob := teste.membro('bob.i@teste.invalid', 'bob.int');
  v_cris := teste.membro('cris.i@teste.invalid', 'cris.int');
  v_dan := teste.membro('dan.i@teste.invalid', 'dan.int');
  v_eve := teste.membro('eve.i@teste.invalid', 'eve.int');

  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Post da Ana');
  perform public.publicar_post(v_p2, 'Segundo post da Ana');
  perform public.publicar_post(v_p3, 'Terceiro post da Ana (fica vivo)');
  perform teste.voltar();

  -- ---------------- Curtidas ----------------
  perform teste.como(v_bob);
  perform teste.ok(public.curtir(v_p1) = 1, 'curtir devolve o total');
  perform teste.ok(public.curtir(v_p1) = 1, 'curtir é idempotente');
  perform teste.voltar();
  perform teste.ok((select curtidas_total = 1 from public.post where id = v_p1), 'contador = 1');
  perform teste.ok((select qtd = 1 and ator_id = v_bob and not (lida_em is not null) from public.notificacao
                     where destinatario_id = v_ana and post_id = v_p1 and tipo = 'curtida'), 'notificação de curtida da Bob');

  perform teste.como(v_cris);
  perform teste.ok(public.curtir(v_p1) = 2, 'segunda curtida');
  perform teste.voltar();
  perform teste.ok((select qtd = 2 and ator_id = v_cris from public.notificacao
                     where destinatario_id = v_ana and post_id = v_p1 and tipo = 'curtida'), 'curtidas agrupadas em uma notificação');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'só uma notificação agrupada');

  perform teste.como(v_ana);
  perform teste.ok(public.curtir(v_p1) = 3, 'autora curte o próprio post');
  perform teste.voltar();
  perform teste.ok((select qtd = 2 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'curtir o próprio post não notifica');
  perform teste.como(v_ana);
  perform public.descurtir(v_p1);
  perform teste.voltar();
  perform teste.ok((select qtd = 2 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'desfazer a curtida própria não mexe na notificação');
  perform teste.ok((select curtidas_total = 2 from public.post where id = v_p1), 'total após a autora descurtir');
  perform teste.como(v_ana);
  perform public.curtir(v_p1);
  perform teste.voltar();

  -- quem curtiu não é exposto: cada pessoa lê só as próprias curtidas
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.curtida$$) = 1, 'membro lê só a própria curtida');
  perform teste.erro($$insert into public.curtida (post_id, perfil_id) values (gen_random_uuid(), auth.uid())$$, 'permission denied');
  perform teste.erro($$delete from public.curtida$$, 'permission denied');
  perform teste.erro($$update public.post set curtidas_total = 999$$, 'permission denied');
  perform teste.voltar();

  perform teste.como(v_cris);
  perform teste.ok(public.descurtir(v_p1) = 2, 'descurtir devolve o total');
  perform public.descurtir(v_p1);
  perform teste.voltar();
  perform teste.ok((select curtidas_total = 2 from public.post where id = v_p1), 'descurtir é idempotente e não passa do real');
  perform teste.ok((select qtd = 1 and ator_id = v_bob from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'notificação reaponta para quem curtiu por último');

  perform teste.como(v_bob);
  perform public.descurtir(v_p1);
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'sem curtidas de outros, a notificação some');
  perform teste.ok((select curtidas_total = 1 from public.post where id = v_p1), 'só a curtida da autora restou');

  -- lida a notificação, uma nova curtida cria outra
  perform teste.como(v_bob);
  perform public.curtir(v_p1);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(public.notificacoes_nao_lidas() = 1, 'uma não lida');
  perform public.marcar_notificacoes_lidas();
  perform teste.ok(public.notificacoes_nao_lidas() = 0, 'marcar tudo como lido');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform public.curtir(v_p1);
  perform teste.voltar();
  perform teste.ok((select count(*) = 2 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida'), 'após ler, nova curtida gera nova notificação');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'curtida' and lida_em is null), 'a antiga continua lida');

  -- post inexistente, removido, de autor suspenso, anônimo
  perform teste.como(v_bob);
  perform teste.erro($$select public.curtir(gen_random_uuid())$$, 'post_nao_encontrado');
  perform teste.erro($$select public.curtir(null)$$, 'post_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.remover_post(v_p2);
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.curtir(%L)$q$, v_p2), 'post_nao_encontrado');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.curtir(%L)$q$, v_p1), 'permission denied');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'oi')$q$, v_p1), 'permission denied');
  perform teste.erro($$select * from public.comentario$$, 'permission denied');
  perform teste.erro($$select * from public.notificacao$$, 'permission denied');
  perform teste.erro($$select * from public.curtida$$, 'permission denied');
  perform teste.erro($$select * from public.notificacoes_nao_lidas()$$, 'permission denied');
  perform teste.erro($$select * from public.buscar_pessoas()$$, 'permission denied');
  perform teste.erro($$select * from public.listar_notificacoes()$$, 'permission denied');
  perform teste.voltar();

  -- ---------------- Comentários ----------------
  perform teste.como(v_bob);
  perform public.comentar(v_c1, v_p1, E'  Primeiro!\r\nSegunda linha  ');
  perform teste.voltar();
  perform teste.ok((select texto = E'Primeiro!\nSegunda linha' from public.comentario where id = v_c1), 'comentário normalizado');
  perform teste.ok((select comentarios_total = 1 from public.post where id = v_p1), 'contador de comentários');
  perform teste.ok((select tipo = 'comentario' and ator_id = v_bob and comentario_id = v_c1 from public.notificacao
                     where destinatario_id = v_ana and tipo = 'comentario'), 'autora do post é notificada');

  -- segundo comentário da mesma pessoa no mesmo post, com a notificação ainda não lida: não gera outra
  perform teste.como(v_bob);
  perform public.comentar(gen_random_uuid(), v_p1, 'Segundo do Bob');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'comentario'), 'comentários seguidos não empilham notificações');
  perform teste.ok((select comentarios_total = 2 from public.post where id = v_p1), 'o contador conta os dois');
  update public.notificacao set lida_em = now() where destinatario_id = v_ana and tipo = 'comentario';
  perform teste.como(v_bob);
  perform public.comentar(gen_random_uuid(), v_p1, 'Terceiro do Bob, depois da leitura');
  perform teste.voltar();
  perform teste.ok((select count(*) = 2 from public.notificacao where destinatario_id = v_ana and tipo = 'comentario'), 'depois de lida, o próximo comentário notifica de novo');
  update public.comentario set removido_em = now(), removido_por = v_bob where post_id = v_p1 and texto in ('Segundo do Bob', 'Terceiro do Bob, depois da leitura');
  perform teste.como(v_ana);
  perform public.comentar(gen_random_uuid(), v_p1, 'Respondendo no meu post');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'comentario'), 'comentar no próprio post não notifica');

  perform teste.como(v_cris);
  perform public.comentar(gen_random_uuid(), v_p1, repeat('😀', 500));
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, repeat('😀', 501))$q$, v_p1), 'texto_invalido');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, '   ')$q$, v_p1), 'comentario_vazio');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, null)$q$, v_p1), 'comentario_vazio');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, E'oi\x07')$q$, v_p1), 'texto_invalido');
  perform teste.erro(format($q$select public.comentar(%L, %L, 'repetido')$q$, v_c1, v_p1), 'duplicate key');
  perform teste.erro($$select public.comentar(null, gen_random_uuid(), 'x')$$, 'comentario_invalido');
  perform teste.erro($$select public.comentar(gen_random_uuid(), gen_random_uuid(), 'x')$$, 'post_nao_encontrado');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'em post removido')$q$, v_p2), 'post_nao_encontrado');
  perform teste.erro($$insert into public.comentario (post_id, autor_id, texto) values (gen_random_uuid(), auth.uid(), 'x')$$, 'permission denied');
  perform teste.erro(format($q$update public.comentario set texto = 'adulterado' where id = %L$q$, v_c1), 'permission denied');
  perform teste.voltar();
  perform teste.ok((select comentarios_total = 3 from public.post where id = v_p1), '3 comentários (Bob, Ana, Cris)');

  -- ordem cronológica e cursor
  update public.comentario set criado_em = now() - interval '3 minutes' where id = v_c1;
  insert into public.comentario (id, post_id, autor_id, texto, criado_em) values (v_c2, v_p1, v_bob, 'segundo', now() - interval '2 minutes');
  insert into public.comentario (id, post_id, autor_id, texto, criado_em) values (v_c3, v_p1, v_bob, 'terceiro', now() - interval '1 minute');
  update public.comentario set criado_em = now() - interval '10 minutes'
   where post_id = v_p1 and id not in (v_c1, v_c2, v_c3);
  perform teste.como(v_cris);
  perform teste.ok((select array_agg(texto order by criado_em, id) filter (where id in (v_c1, v_c2, v_c3)) = array[E'Primeiro!\nSegunda linha', 'segundo', 'terceiro']
                      from public.listar_comentarios(v_p1, null, null, 50)), 'comentários em ordem cronológica');
  perform teste.ok(teste.contar(format($q$select * from public.listar_comentarios(%L, null, null, 2)$q$, v_p1)) = 2, 'limite de página');
  select criado_em, id into v_cur_em, v_cur_id from public.listar_comentarios(v_p1, null, null, 50) order by criado_em desc, id desc offset 1 limit 1;
  perform teste.ok((select count(*) = 1 from public.listar_comentarios(v_p1, v_cur_em, v_cur_id, 50)), 'cursor devolve só os seguintes');
  perform teste.ok((select eh_meu from public.listar_comentarios(v_p1, null, null, 50) where autor_id = v_cris), 'eh_meu');
  perform teste.voltar();

  -- remover: só o autor; mesma resposta para alheio e inexistente
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.remover_comentario(%L)$q$, v_c1), 'comentario_nao_encontrado');
  perform teste.erro($$select public.remover_comentario(gen_random_uuid())$$, 'comentario_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.remover_comentario(v_c3);
  perform teste.erro(format($q$select public.remover_comentario(%L)$q$, v_c3), 'comentario_nao_encontrado');
  perform teste.voltar();
  perform teste.ok((select comentarios_total = 4 from public.post where id = v_p1), 'remover diminui o contador (5 - 1)');
  perform teste.ok((select removido_em is not null and removido_por = v_bob from public.comentario where id = v_c3), 'exclusão lógica');
  perform teste.como(v_cris);
  perform teste.ok(not exists (select 1 from public.listar_comentarios(v_p1) where id = v_c3), 'removido some da lista');
  perform teste.voltar();

  -- comentário some com autor suspenso e com o post removido
  update public.perfil set status = 'suspenso' where id = v_bob;
  perform teste.como(v_cris);
  perform teste.ok(not exists (select 1 from public.listar_comentarios(v_p1) where autor_id = v_bob), 'comentário de autor suspenso some');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = v_bob;

  -- ---------------- Seguir, notificações e limites ----------------
  perform teste.como(v_ana);
  perform public.seguir(v_bob);
  perform public.deixar_de_seguir(v_bob);
  perform public.seguir(v_bob);
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'seguidor' and ator_id = v_ana),
                   'seguir/deixar/seguir em laço gera uma só notificação');
  perform teste.como(v_bob);
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id <> v_bob), 'membro lê só as próprias notificações');
  perform teste.ok(not exists (select 1 from public.listar_notificacoes(null, null, 50) where ator_usuario = 'bob.int'), 'sem notificação sobre si mesmo');
  perform teste.ok(exists (select 1 from public.listar_notificacoes(null, null, 50) where tipo = 'seguidor' and ator_usuario = 'ana.int'), 'lista traz o seguidor');
  perform teste.erro($$insert into public.notificacao (destinatario_id, tipo) values (auth.uid(), 'moderacao')$$, 'permission denied');
  perform teste.erro($$update public.notificacao set lida_em = null$$, 'permission denied');
  perform teste.erro($$delete from public.notificacao$$, 'permission denied');
  perform teste.erro($$select * from private.limite_uso$$, 'permission denied');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok(teste.contar(format($q$select * from public.notificacao where destinatario_id = %L$q$, v_ana)) = 0, 'não lê notificações alheias');
  perform teste.voltar();

  -- notificação cujo post foi removido não aparece
  perform teste.como(v_ana);
  perform teste.ok(exists (select 1 from public.listar_notificacoes(null, null, 50) where post_id = v_p1 and post_trecho = 'Post da Ana'), 'notificação com trecho do post');
  perform public.remover_post(v_p1);
  perform teste.ok(not exists (select 1 from public.listar_notificacoes(null, null, 50) where post_id = v_p1), 'notificação de post removido some');
  perform teste.voltar();

  -- retenção de 90 dias e teto de 99
  insert into public.notificacao (destinatario_id, tipo, criado_em, lida_em) values (v_ana, 'moderacao', now() - interval '91 days', now() - interval '90 days');
  insert into public.notificacao (destinatario_id, tipo, texto) select v_dan, 'moderacao', 'aviso ' || g from generate_series(1, 120) g;
  perform teste.como(v_ana);
  perform public.marcar_notificacoes_lidas();
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_ana and criado_em < now() - interval '90 days'), 'notificações com mais de 90 dias são apagadas');
  perform teste.como(v_dan);
  perform teste.ok(public.notificacoes_nao_lidas() = 99, 'contador de não lidas tem teto de 99');
  perform teste.ok(teste.contar($$select * from public.listar_notificacoes(null, null, 500)$$) = 50, 'página de notificações tem teto de 50');
  perform teste.voltar();

  -- limites de uso (janela de 1 minuto; se a execução cruzar a virada do minuto, rode de novo)
  perform teste.como(v_eve);
  for v_i in 1..10 loop
    perform public.comentar(gen_random_uuid(), v_p3, 'comentário ' || v_i);
  end loop;
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'décimo primeiro')$q$, v_p3), 'limite_comentarios');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.comentar(gen_random_uuid(), v_p3, 'outra pessoa não é afetada');
  perform teste.voltar();

  perform teste.como(v_eve);
  for v_i in 1..60 loop
    if v_i % 2 = 1 then perform public.curtir(v_p3); else perform public.descurtir(v_p3); end if;
  end loop;
  perform teste.erro(format($q$select public.curtir(%L)$q$, v_p3), 'limite_acoes');
  perform teste.erro(format($q$select public.descurtir(%L)$q$, v_p3), 'limite_acoes');
  perform teste.voltar();
  perform teste.ok((select curtidas_total = 0 from public.post where id = v_p3), 'contador coerente após 60 alternâncias');
  perform teste.ok((select count(*) = 0 from public.curtida where post_id = v_p3), 'sem curtidas sobrando');

  perform teste.como(v_eve);
  for v_i in 1..30 loop
    if v_i % 2 = 1 then perform public.seguir(v_ana); else perform public.deixar_de_seguir(v_ana); end if;
  end loop;
  perform teste.erro(format($q$select public.seguir(%L)$q$, v_ana), 'limite_acoes');
  perform teste.voltar();

  -- ---------------- Diretório de pessoas ----------------
  perform teste.como(v_ana);
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('.int', null, null, 50)$$) = 4, 'diretório lista os outros 4 e exclui a própria pessoa');
  perform teste.ok(not exists (select 1 from public.buscar_pessoas('.int', null, null, 50) where usuario = 'ana.int'), 'não lista a si mesma');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('BOB', null, null, 50)$$) = 1, 'busca por nome sem diferenciar maiúsculas');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('cris.i', null, null, 50)$$) = 1, 'busca por @usuario');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('%', null, null, 50)$$) = 0, 'curinga % é escapado');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('_', null, null, 50)$$) = 0, 'curinga _ é escapado');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('\', null, null, 50)$$) = 0, 'barra invertida é escapada');
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas(repeat('x', 5000), null, null, 50)$$) = 0, 'busca longa é cortada em 40');
  perform teste.ok((select eu_sigo from public.buscar_pessoas('bob.int')), 'eu_sigo aparece');
  -- paginação estável sem repetir
  perform teste.ok((select count(*) from public.buscar_pessoas('.int', null, null, 2)) = 2, 'página de 2');
  select nome_ordem, id into v_nome, v_cur_id from public.buscar_pessoas('.int', null, null, 2) order by nome_ordem desc, id desc limit 1;
  perform teste.ok((select count(*) from public.buscar_pessoas('.int', v_nome, v_cur_id, 50)) = 2, 'segunda página traz o resto, sem repetir');
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_dan;
  perform teste.como(v_ana);
  perform teste.ok(teste.contar($$select * from public.buscar_pessoas('.int', null, null, 50)$$) = 3, 'suspenso some do diretório');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = v_dan;

  -- ---------------- Listas de seguidores ----------------
  perform teste.como(v_bob);
  perform public.seguir(v_ana);
  perform teste.voltar();
  perform teste.como(v_cris);
  perform public.seguir(v_ana);
  perform teste.ok(teste.contar(format($q$select * from public.listar_seguidores(%L, 'seguidores', null, null, 50)$q$, v_ana)) = 2, 'seguidores de Ana (Bob e Cris)');
  perform teste.ok(teste.contar(format($q$select * from public.listar_seguidores(%L, 'seguindo', null, null, 50)$q$, v_ana)) = 1, 'Ana segue só Bob');
  perform teste.ok((select eu_sigo from public.listar_seguidores(v_ana, 'seguidores', null, null, 50) where id = v_bob) is not true, 'Cris não segue Bob');
  perform teste.ok((select eh_eu from public.listar_seguidores(v_ana, 'seguidores', null, null, 50) where id = v_cris), 'eh_eu');
  perform teste.ok(teste.contar(format($q$select * from public.listar_seguidores(%L, 'invalido', null, null, 50)$q$, v_ana)) = 0, 'tipo inválido não devolve nada');
  perform teste.ok(teste.contar(format($q$select * from public.listar_seguidores(%L, 'seguidores', null, null, 1)$q$, v_ana)) = 1, 'limite');
  perform teste.voltar();

  -- ---------------- Suspenso ----------------
  update public.perfil set status = 'suspenso' where id = v_cris;
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.curtir(%L)$q$, v_p3), 'sem_permissao');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x')$q$, v_p3), 'sem_permissao');
  perform teste.erro($$select public.marcar_notificacoes_lidas()$$, 'sem_permissao');
  perform teste.ok(teste.contar($$select * from public.notificacao$$) = 0, 'suspenso não lê notificações');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
