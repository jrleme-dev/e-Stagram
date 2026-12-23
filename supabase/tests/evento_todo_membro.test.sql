-- Testes SQL: todo membro ativo cria eventos, com limites (ticket 55). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: as migrations 20261223150000_evento_endereco.sql e 20261223160000_evento_todo_membro.sql e este arquivo juntos, na mesma transação, e depois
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
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_org uuid; v_ana uuid; v_bob uuid; v_sus uuid;
  v_ini timestamptz := date_trunc('minute', now()) + interval '5 days';
  v_e1 uuid; v_e2 uuid; v_e3 uuid; v_n integer; v_post uuid;
begin
  v_adm := teste.membro('adm.tm@teste.invalid', 'adm.tm');
  v_org := teste.membro('org.tm@teste.invalid', 'org.tm');
  v_ana := teste.membro('ana.tm@teste.invalid', 'ana.tm');
  v_bob := teste.membro('bob.tm@teste.invalid', 'bob.tm');
  v_sus := teste.membro('sus.tm@teste.invalid', 'sus.tm');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.como(v_adm, 'aal2');
  perform public.evento_conceder_organizador(v_org);
  perform teste.voltar();

  -- ===== Anônimo e suspenso não criam =====
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Sala', null)$q$, gen_random_uuid(), v_ini), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.ok(public.evento_sou_organizador() = false, 'suspenso não cria');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Sala', null)$q$, gen_random_uuid(), v_ini), 'sem_permissao');
  perform teste.voltar();

  -- ===== Membro comum cria o primeiro; o segundo no mesmo dia é barrado =====
  perform teste.como(v_ana);
  perform teste.ok(public.evento_sou_organizador() = true, 'membro ativo pode criar');
  v_post := gen_random_uuid();
  v_e1 := (public.evento_criar(v_post, 'Churrasco do time', '', v_ini, null, false, 'Quadra', null) ->> 'id')::uuid;
  perform teste.ok((select autor_id from public.post where evento_id = v_e1) = v_ana, 'o membro é o autor do post do evento');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Outro evento', '', %L, null, false, 'Sala', null)$q$, gen_random_uuid(), v_ini), 'limite_eventos');
  perform teste.voltar();

  -- ===== Teto de 2 ativos: o 1 por dia só vale pelas últimas 24 h; envelhecer o primeiro e criar o segundo e o terceiro =====
  update public.evento set criado_em = now() - interval '3 days' where id = v_e1;
  perform teste.como(v_ana);
  v_e2 := (public.evento_criar(gen_random_uuid(), 'Segundo evento', '', v_ini, null, false, 'Sala 2', null) ->> 'id')::uuid;
  perform teste.voltar();
  update public.evento set criado_em = now() - interval '2 days' where id = v_e2;
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Terceiro evento', '', %L, null, false, 'Sala 3', null)$q$, gen_random_uuid(), v_ini), 'limite_eventos_ativos');
  -- Cancelar um libera vaga.
  perform public.evento_cancelar(v_e1);
  v_e3 := (public.evento_criar(gen_random_uuid(), 'Terceiro evento', '', v_ini, null, false, 'Sala 3', null) ->> 'id')::uuid;
  perform teste.ok(v_e3 is not null, 'depois de cancelar, cria de novo');
  perform teste.voltar();

  -- ===== Gestão: só o criador (ou o admin) mexe =====
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, v_e2), 'sem_permissao');
  perform teste.erro(format($q$select public.evento_editar(%L, 'Hack', '', %L, null, false, 'Sala', null)$q$, v_e2, v_ini), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.evento_editar(v_e2, 'Segundo evento (editado)', '', v_ini, null, false, 'Sala 2', null);
  perform teste.ok((select titulo from public.evento where id = v_e2) = 'Segundo evento (editado)', 'o criador edita o próprio evento');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.evento_cancelar(v_e2, 'Moderação de teste');
  perform teste.ok((select estado from public.evento where id = v_e2) = 'cancelado', 'o admin cancela evento de membro');
  perform teste.voltar();

  -- ===== Organizador e admin mantêm 10 por dia, sem teto de ativos =====
  perform teste.como(v_org);
  for v_n in 1..10 loop
    perform public.evento_criar(gen_random_uuid(), 'Evento org ' || v_n, '', v_ini, null, false, 'Sede', null);
  end loop;
  perform teste.erro(format($q$select public.evento_criar(%L, 'Evento org 11', '', %L, null, false, 'Sede', null)$q$, gen_random_uuid(), v_ini), 'limite_eventos');
  perform teste.voltar();

  -- ===== Auditoria marca se foi organizador =====
  perform teste.ok((select (detalhes ->> 'organizador')::boolean from public.log_auditoria
                     where acao = 'evento_criado' and alvo_id = v_e3::text) = false, 'auditoria: criado por membro comum');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
