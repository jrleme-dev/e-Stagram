-- Testes SQL das menções em comentários (ticket 32). Rode em transação revertida (dev); termina com rollback e imprime TESTES_OK.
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
  v_ana uuid; v_bob uuid; v_cris uuid; v_eve uuid; v_sus uuid;
  v_p uuid := gen_random_uuid(); v_c1 uuid := gen_random_uuid(); v_c2 uuid := gen_random_uuid(); 
begin
  v_ana := teste.membro('ana.m@teste.invalid', 'ana.men');
  v_bob := teste.membro('bob.m@teste.invalid', 'bob.men');
  v_cris := teste.membro('cris.m@teste.invalid', 'cris.men');
  v_eve := teste.membro('eve.m@teste.invalid', 'eve.men');
  v_sus := teste.membro('sus.m@teste.invalid', 'sus.men');
  perform teste.mutuos(v_bob, v_cris); perform teste.mutuos(v_bob, v_sus);   -- só se marca quem é mútuo (ticket 61)
  update public.perfil set status = 'suspenso' where id = v_sus;

  perform teste.como(v_ana);
  perform public.publicar_post(v_p, 'Post da Ana');
  perform teste.voltar();
  update public.notificacao set lida_em = now();

  -- Bob marca Cris, ele mesmo, um suspenso e um usuário que não existe: só Cris vale.
  perform teste.como(v_bob);
  perform public.comentar(v_c1, v_p, 'Oi @cris.men, @bob.men, @sus.men e @ninguem.xyz');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.comentario_mencao where comentario_id = v_c1 and mencionado_id = v_cris), 'só Cris foi marcada');
  perform teste.ok((select count(*) = 1 from public.comentario_mencao where comentario_id = v_c1), 'não marca a si, suspenso nem inexistente');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_cris and tipo = 'mencao' and comentario_id = v_c1 and ator_id = v_bob),
                   'Cris recebe o aviso de menção com o comentário');

  -- Mesma pessoa marcada em outro comentário: aviso novo; e-mail não conta.
  perform teste.como(v_bob);
  perform public.comentar(v_c2, v_p, 'De novo @cris.men e fulano@eve.men');
  perform teste.voltar();
  perform teste.ok((select count(*) = 2 from public.notificacao where destinatario_id = v_cris and tipo = 'mencao'), 'um aviso por comentário');
  perform teste.ok((select count(*) = 0 from public.comentario_mencao where comentario_id = v_c2 and mencionado_id = v_eve), 'e-mail não vira menção');

  -- Leitura: só por função; tabela fechada.
  perform teste.como(v_eve);
  perform teste.ok((select count(*) = 1 from public.mencoes_de_comentarios(array[v_c1]) where usuario = 'cris.men'), 'membro lê quem foi marcado');
  perform teste.erro('select * from public.comentario_mencao', 'permission denied');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro(format('select * from public.mencoes_de_comentarios(array[%L::uuid])', v_c1), 'permission denied');
  perform teste.erro(format($q$select public.comentar(%L, %L, 'oi @cris.men')$q$, gen_random_uuid(), v_p), 'permission denied');
  perform teste.voltar();

  -- Remover o comentário apaga a menção e a lista deixa de mostrá-la.
  perform teste.como(v_bob);
  perform public.remover_comentario(v_c1);
  perform teste.voltar();
  perform teste.como(v_eve);
  perform teste.ok((select count(*) = 0 from public.mencoes_de_comentarios(array[v_c1])), 'comentário removido não expõe menção');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
