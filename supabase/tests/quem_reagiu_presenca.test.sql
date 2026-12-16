-- Testes SQL de quem reagiu e presença online (tickets 38 e 39). Transação revertida; imprime TESTES_OK.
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

do $teste$
declare v_ana uuid; v_bob uuid; v_cris uuid; v_sus uuid; v_p uuid := gen_random_uuid(); v_c uuid := gen_random_uuid(); v_n bigint;
begin
  v_ana := teste.membro('ana.qr@teste.invalid', 'ana.qr');
  v_bob := teste.membro('bob.qr@teste.invalid', 'bob.qr');
  v_cris := teste.membro('cris.qr@teste.invalid', 'cris.qr');
  v_sus := teste.membro('sus.qr@teste.invalid', 'sus.qr');
  perform teste.como(v_ana);
  perform public.publicar_post(v_p, 'Post da Ana para reagir');
  perform public.comentar(v_c, v_p, 'Comentário da Ana');
  perform public.reagir_post(v_p, 'fogo');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.reagir_post(v_p, 'riso');
  perform public.reagir_comentario(v_c, 'joia');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform public.reagir_post(v_p, 'triste');
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Anônimo: nada.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select * from public.quem_reagiu('post', %L)$q$, v_p), 'permission denied');
  perform teste.erro('select public.registrar_presenca()', 'permission denied');
  perform teste.erro('select * from public.presencas_online(array[gen_random_uuid()])', 'permission denied');
  perform teste.erro('select * from public.presenca', 'permission denied');
  perform teste.voltar();

  -- Quem reagiu (post): mostra @ e reação, sem o suspenso; marca "eu".
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 2 from public.quem_reagiu('post', v_p)), 'post: 2 reações visíveis (suspenso fica de fora)');
  perform teste.ok((select reacao = 'riso' and usuario = 'bob.qr' and not eu from public.quem_reagiu('post', v_p) where perfil_id = v_bob), 'post: @ e reação do Bob');
  perform teste.ok((select count(*) = 1 from public.quem_reagiu('comentario', v_c)), 'comentário: 1 reação');
  perform teste.ok((select usuario = 'bob.qr' and reacao = 'joia' from public.quem_reagiu('comentario', v_c)), 'comentário: @ e reação');
  perform teste.ok((select count(*) = 1 from public.quem_reagiu('post', v_p, 1)), 'limite respeitado');
  perform teste.erro(format($q$select * from public.quem_reagiu('outro', %L)$q$, v_p), 'pedido_invalido');
  perform teste.erro($q$select * from public.quem_reagiu('post', null)$q$, 'pedido_invalido');
  perform teste.erro($q$select * from public.quem_reagiu('post', gen_random_uuid())$q$, 'alvo_nao_encontrado');
  perform teste.erro($q$select * from public.quem_reagiu('comentario', gen_random_uuid())$q$, 'alvo_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.erro(format($q$select * from public.quem_reagiu('post', %L)$q$, v_p), 'sem_permissao');
  perform teste.voltar();
  -- Post removido: some.
  update public.post set removido_em = now() where id = v_p;
  perform teste.como(v_cris);
  perform teste.erro(format($q$select * from public.quem_reagiu('post', %L)$q$, v_p), 'alvo_nao_encontrado');
  perform teste.voltar();
  update public.post set removido_em = null where id = v_p;

  -- Presença: ninguém online antes do batimento; depois sim; ocultar vira offline.
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 0 from public.presencas_online(array[v_ana, v_bob])), 'sem batimento = offline');
  perform teste.ok(public.minha_config_presenca() is true, 'padrão: mostrar');
  perform teste.erro($q$select public.definir_mostrar_presenca(null)$q$, 'pedido_invalido');
  perform teste.erro($q$select * from public.presencas_online(array(select gen_random_uuid() from generate_series(1, 101)))$q$, 'pedido_invalido');
  perform teste.voltar();
  perform teste.como(v_ana); perform public.registrar_presenca(); perform teste.voltar();
  perform teste.como(v_bob); perform public.registrar_presenca(); perform public.registrar_presenca(); perform teste.voltar();
  perform teste.como(v_sus); perform teste.erro('select public.registrar_presenca()', 'sem_permissao'); perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 2 from public.presencas_online(array[v_ana, v_bob, v_cris])), 'Ana e Bob online, Cris sem batimento');
  perform teste.voltar();
  -- Batimento repetido em menos de 20 s não regrava.
  perform teste.ok((select visto_em > now() - interval '20 seconds' from public.presenca where perfil_id = v_bob), 'batimento gravado');
  -- Expira em 2 minutos.
  update public.presenca set visto_em = now() - interval '3 minutes' where perfil_id = v_ana;
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 1 and bool_and(presencas_online = v_bob) from public.presencas_online(array[v_ana, v_bob])), 'Ana expirou, Bob segue online');
  perform teste.voltar();
  -- Bob oculta: aparece offline para os outros; a opção persiste.
  perform teste.como(v_bob); perform public.definir_mostrar_presenca(false);
  perform teste.ok(public.minha_config_presenca() is false, 'config oculta salva');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 0 from public.presencas_online(array[v_ana, v_bob])), 'oculto aparece offline');
  perform teste.voltar();
  -- Ocultar não zera o batimento: ao mostrar de novo volta online.
  perform teste.como(v_bob); perform public.definir_mostrar_presenca(true); perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 1 from public.presencas_online(array[v_ana, v_bob])), 'mostrar de novo volta online');
  perform teste.voltar();
  -- Suspenso nunca aparece online.
  update public.presenca set visto_em = now() where perfil_id = v_ana;
  update public.perfil set status = 'suspenso' where id = v_ana;
  perform teste.como(v_cris);
  perform teste.ok((select count(*) = 1 from public.presencas_online(array[v_ana, v_bob])), 'suspenso fica offline');
  perform teste.voltar();
  -- Apagar o perfil limpa a presença (cascade).
  delete from auth.users where id = v_bob;
  select count(*) into v_n from public.presenca where perfil_id = v_bob;
  perform teste.ok(v_n = 0, 'presença some com a conta');
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
