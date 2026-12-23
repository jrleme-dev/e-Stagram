-- Testes SQL: editar o próprio comentário (ticket 60). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: a migration 20261223190000_comentario_editar.sql e este arquivo juntos, na mesma transação, e depois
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
  v_ana uuid; v_bob uuid; v_cris uuid; v_sus uuid; v_m1 uuid; v_m2 uuid; v_m3 uuid; v_m4 uuid; v_m5 uuid; v_m6 uuid;
  v_p uuid := gen_random_uuid(); v_c uuid := gen_random_uuid(); v_r uuid := gen_random_uuid(); v_c2 uuid := gen_random_uuid();
  v_ed timestamptz; v_n integer; v_i integer;
begin
  v_ana := teste.membro('ana.ed@teste.invalid', 'ana.ed');
  v_bob := teste.membro('bob.ed@teste.invalid', 'bob.ed');
  v_cris := teste.membro('cris.ed@teste.invalid', 'cris.ed');
  v_sus := teste.membro('sus.ed@teste.invalid', 'sus.ed');
  v_m1 := teste.membro('m1.ed@teste.invalid', 'mm.um');
  v_m2 := teste.membro('m2.ed@teste.invalid', 'mm.dois');
  v_m3 := teste.membro('m3.ed@teste.invalid', 'mm.tres');
  v_m4 := teste.membro('m4.ed@teste.invalid', 'mm.quatro');
  v_m5 := teste.membro('m5.ed@teste.invalid', 'mm.cinco');
  v_m6 := teste.membro('m6.ed@teste.invalid', 'mm.seis');
  perform teste.mutuos(v_ana, v_m1); perform teste.mutuos(v_ana, v_m2); perform teste.mutuos(v_ana, v_m3);
  perform teste.mutuos(v_ana, v_m4); perform teste.mutuos(v_ana, v_m5); perform teste.mutuos(v_ana, v_m6);   -- ticket 61

  perform teste.como(v_bob);
  perform public.publicar_post(v_p, 'Post do Bob');
  perform teste.voltar();

  -- Anônimo não edita.
  perform teste.como_anonimo();
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, 'x'), 'sem_permissao|permission denied');
  perform teste.voltar();

  -- Ana comenta e edita.
  perform teste.como(v_ana);
  perform public.comentar(v_c, v_p, 'Texto original');
  perform public.editar_comentario(v_c, '  Texto novo  ');
  perform teste.ok((select texto from public.comentario where id = v_c) = 'Texto novo', 'texto trocado e normalizado');
  perform teste.ok((select editado_em from public.comentario where id = v_c) is not null, 'marcado como editado');
  perform teste.ok((select l.editado_em is not null and l.texto = 'Texto novo' from public.listar_comentarios(v_p) l where l.id = v_c), 'a lista traz o texto novo e editado_em');
  v_ed := (select editado_em from public.comentario where id = v_c);
  -- Sem mudança real: não marca de novo.
  perform public.editar_comentario(v_c, 'Texto novo');
  perform teste.ok((select editado_em from public.comentario where id = v_c) = v_ed, 'sem mudança não altera editado_em');
  -- Validações.
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, '   '), 'comentario_vazio');
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, repeat('a', 501)), 'texto_invalido');
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, 'a' || chr(1) || 'b'), 'texto_invalido');
  perform teste.erro(format('select public.editar_comentario(%L, %L)', gen_random_uuid(), 'x'), 'comentario_nao_encontrado');
  perform teste.ok((select texto from public.comentario where id = v_c) = 'Texto novo', 'validação recusada não mexe no texto');
  perform teste.voltar();

  -- Outra pessoa não edita (mesmo erro de "não existe"); o autor do post também não.
  perform teste.como(v_cris);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, 'invadido'), 'comentario_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, 'invadido'), 'comentario_nao_encontrado');
  perform teste.voltar();
  perform teste.ok((select texto from public.comentario where id = v_c) = 'Texto novo', 'ninguém além da autora altera');

  -- A janela de 30 minutos.
  update public.comentario set criado_em = now() - interval '31 minutes' where id = v_c;
  perform teste.como(v_ana);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c, 'tarde demais'), 'janela_expirada');
  perform teste.voltar();
  update public.comentario set criado_em = now() - interval '29 minutes' where id = v_c;
  perform teste.como(v_ana);
  perform public.editar_comentario(v_c, 'ainda dá');
  perform teste.voltar();

  -- Resposta também se edita; comentário removido não.
  perform teste.como(v_bob);
  perform public.comentar(v_r, v_p, 'Resposta do Bob', v_c);
  perform public.editar_comentario(v_r, 'Resposta editada');
  perform teste.ok((select l.editado_em is not null and l.texto = 'Resposta editada' from public.listar_respostas(v_c) l where l.id = v_r), 'resposta editada aparece na lista');
  perform public.remover_comentario(v_r);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_r, 'x'), 'comentario_nao_encontrado');
  perform teste.voltar();

  -- Menções: novas pessoas recebem aviso; quem já estava não é avisado de novo; mais de 5 no total é recusado.
  -- (As tabelas de menção e de aviso são fechadas aos clientes: as conferências rodam fora do papel de membro.)
  perform teste.como(v_ana);
  perform public.comentar(v_c2, v_p, 'sem marcação');
  perform public.editar_comentario(v_c2, 'agora com @mm.um');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.comentario_mencao where comentario_id = v_c2) = 1, 'menção nova registrada na edição');
  perform teste.como(v_ana);
  perform public.editar_comentario(v_c2, 'agora com @mm.um e @mm.dois');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.comentario_mencao where comentario_id = v_c2) = 2, 'só a nova entra; a antiga não duplica');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and comentario_id = v_c2 and destinatario_id = v_m1) = 1, 'quem já estava marcado não é avisado de novo');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and comentario_id = v_c2 and destinatario_id = v_m2) = 1, 'quem entrou na edição é avisado');
  perform teste.como(v_ana);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', v_c2, '@mm.um @mm.dois @mm.tres @mm.quatro @mm.cinco @mm.seis'), 'mencoes_excesso');
  perform teste.voltar();
  perform teste.ok((select texto from public.comentario where id = v_c2) = 'agora com @mm.um e @mm.dois', 'edição recusada desfaz tudo');
  perform teste.como(v_ana);
  perform teste.erro('select 1 from public.comentario_mencao', 'permission denied');
  perform teste.voltar();

  -- Limite de 10 edições por minuto.
  perform teste.como(v_ana);
  for v_i in 1..20 loop
    begin
      perform public.editar_comentario(v_c2, 'edição ' || v_i);
    exception when others then
      if sqlerrm !~ 'limite_comentarios' then raise; end if;
      v_n := v_i; exit;
    end;
  end loop;
  perform teste.ok(v_n is not null and v_n <= 11, 'o limite por minuto bloqueia as edições em excesso');
  perform teste.voltar();

  -- Suspenso não edita.
  perform teste.como(v_sus);
  perform public.comentar(gen_random_uuid(), v_p, 'antes de suspender');
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.como(v_sus);
  perform teste.erro(format('select public.editar_comentario(%L, %L)', (select id from public.comentario where autor_id = v_sus limit 1), 'x'), 'sem_permissao');
  perform teste.voltar();

  -- Função fechada para anônimo.
  perform teste.ok(not has_function_privilege('anon', 'public.editar_comentario(uuid, text)', 'execute'), 'anon sem execute');
  perform teste.ok(has_function_privilege('authenticated', 'public.editar_comentario(uuid, text)', 'execute'), 'authenticated com execute');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
