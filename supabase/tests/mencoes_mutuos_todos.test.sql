-- Ticket 61: menções só entre seguidores mútuos; admin marca sem seguir e é o único com @todos. Transação revertida.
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

create function teste.mutuos(p_a uuid, p_b uuid) returns void language plpgsql as $$
begin
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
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
  adm uuid; ana uuid; bia uuid; cai uuid; dan uuid;
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); p3 uuid := gen_random_uuid(); p4 uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); c4 uuid := gen_random_uuid(); c5 uuid := gen_random_uuid();
  v_ativos integer;
begin
  adm := teste.membro('adm-t61@teste.invalid', 'adm.t61');
  ana := teste.membro('ana-t61@teste.invalid', 'ana.t61');
  bia := teste.membro('bia-t61@teste.invalid', 'bia.t61');
  cai := teste.membro('cai-t61@teste.invalid', 'cai.t61');
  dan := teste.membro('dan-t61@teste.invalid', 'dan.t61');
  update public.perfil set papel = 'admin' where id = adm;
  perform teste.mutuos(ana, bia);
  insert into public.seguidor (seguidor_id, seguido_id) values (ana, dan);   -- só a Ana segue o Dan: não é mútuo

  -- ===== Membro comum em posts: só mútuo é marcado; o resto é ignorado em silêncio =====
  perform teste.como(ana);
  perform public.publicar_post(p1, 'oi @bia.t61 @cai.t61 @dan.t61 @todos');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_mencao where post_id = p1) = 1 and exists (select 1 from public.post_mencao where post_id = p1 and mencionado_id = bia), 'só a Bia (mútua) foi marcada');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1) = 1, 'só a Bia foi avisada; @todos de membro comum não faz nada');
  insert into public.seguidor (seguidor_id, seguido_id) values (dan, ana);
  perform teste.como(ana);
  perform public.editar_post(p1, 'oi @bia.t61 @dan.t61');
  perform teste.voltar();
  perform teste.ok(exists (select 1 from public.notificacao where tipo = 'mencao' and post_id = p1 and destinatario_id = dan), 'quando o Dan segue de volta, a marcação vale');

  -- ===== Comentários: mesma regra =====
  perform teste.como(ana);
  perform public.comentar(c1, p1, 'oi @bia.t61 @cai.t61 @todos');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.comentario_mencao where comentario_id = c1) = 1, 'comentário: só a mútua');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and comentario_id = c1) = 1, 'comentário: @todos de membro comum não faz nada');

  -- ===== Sugestões =====
  perform teste.como(ana);
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('bia')$$) = 1, 'mútuo é sugerido');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('cai')$$) = 0, 'quem não é mútuo não é sugerido');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('tod')$$) = 0, 'membro comum não vê "todos"');
  perform teste.voltar();
  perform teste.como(adm, 'aal2');
  perform teste.ok((select usuario from public.sugerir_mencoes('tod') limit 1) = 'todos', 'admin vê "todos" primeiro');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('cai.t')$$) = 1, 'admin vê quem não segue');
  perform teste.voltar();
  perform teste.como(adm, 'aal1');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('tod')$$) = 0, 'admin sem 2FA não vê "todos"');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('cai.t')$$) = 0, 'admin sem 2FA não marca sem seguir');
  perform teste.voltar();

  -- ===== Admin com 2FA: marca sem seguir =====
  perform teste.como(adm, 'aal2');
  perform public.publicar_post(p2, 'oi @cai.t61');
  perform teste.voltar();
  perform teste.ok(exists (select 1 from public.notificacao where tipo = 'mencao' and post_id = p2 and destinatario_id = cai and ator_id = adm), 'admin marca sem seguir (post)');
  perform teste.como(adm, 'aal2');
  perform public.comentar(c2, p1, 'oi @cai.t61');
  perform teste.voltar();
  perform teste.ok(exists (select 1 from public.notificacao where tipo = 'mencao' and comentario_id = c2 and destinatario_id = cai), 'admin marca sem seguir (comentário)');
  -- sem 2FA: sem poder extra
  perform teste.como(adm, 'aal1');
  perform public.publicar_post(p3, 'oi @cai.t61 @todos');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.notificacao where tipo = 'mencao' and post_id = p3), 'admin sem 2FA fica como membro comum');

  -- ===== @todos (admin): um aviso por membro ativo, sem repetir; não grava um link por pessoa =====
  select count(*) into v_ativos from public.perfil where status = 'ativo' and id <> adm;
  perform teste.como(adm, 'aal2');
  perform public.editar_post(p3, 'aviso @todos e @cai.t61');
  perform public.editar_post(p3, 'aviso @todos e @cai.t61!');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p3) = v_ativos, '@todos avisa cada membro ativo uma vez (editar não repete)');
  perform teste.ok(not exists (select 1 from public.notificacao where tipo = 'mencao' and post_id = p3 and destinatario_id = adm), 'o admin não avisa a si mesmo');
  perform teste.ok((select count(*) from public.post_mencao where post_id = p3) = 1, '@todos não grava um link por pessoa');
  perform teste.ok((select count(*) from public.log_auditoria where ator = adm and acao = 'mencao_todos') = 1, 'o @todos fica na auditoria');

  -- bloqueio vale para @todos; suspenso não é avisado
  insert into public.bloqueio (quem, bloqueado) values (ana, adm);
  update public.perfil set status = 'suspenso' where id = dan;
  perform teste.como(adm, 'aal2');
  perform public.comentar(c3, p3, 'olá @todos');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.notificacao where tipo = 'mencao' and comentario_id = c3 and destinatario_id in (ana, dan)), '@todos não avisa quem tem bloqueio com o admin nem suspenso');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and comentario_id = c3 and destinatario_id = bia) = 1, '@todos em comentário avisa os demais');
  -- teto de 3 @todos por dia (posts e comentários somam)
  perform teste.como(adm, 'aal2');
  perform public.publicar_post(p4, 'terceiro @todos');
  perform teste.erro(format($f$select public.comentar(%L, %L, 'quarto @todos')$f$, c4, p4), 'limite_todos');
  perform teste.erro(format($f$select public.publicar_post(%L, 'quinto @todos')$f$, gen_random_uuid()), 'limite_todos');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where ator = adm and acao = 'mencao_todos') = 3, 'três usos na auditoria; o quarto foi recusado e desfeito');
  perform teste.ok(not exists (select 1 from public.comentario where id = c4), 'comentário recusado não fica gravado');
  perform teste.ok((select acao from public.log_auditoria where ator = adm and acao = 'mencao_todos' limit 1) = 'mencao_todos' and
                   (select detalhes ->> 'destinatarios' from public.log_auditoria where ator = adm and alvo_id = p3::text and acao = 'mencao_todos') = (v_ativos - 1)::text, 'a auditoria guarda quantos receberam (menos o Cai, já avisado pela marcação direta)');

  -- ===== "todos" é reservado =====
  perform teste.ok(private.usuario_reservado_sistema('todos') and private.usuario_reservado_sistema('todas') and not private.usuario_reservado_sistema('ana.t61'), '"todos" e "todas" são reservados');
end
$teste$;

do $fim$ begin raise exception 'TESTES_OK_REVERTIDO'; end $fim$;
