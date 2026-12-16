-- Testes SQL das reações em posts e comentários (ticket 27). Rode em transação revertida (dev); termina com rollback e imprime TESTES_OK.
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
  v_ana uuid; v_bob uuid; v_cris uuid;
  v_p1 uuid := gen_random_uuid(); v_c1 uuid := gen_random_uuid();
begin
  v_ana := teste.membro('ana.re@teste.invalid', 'ana.rea');
  v_bob := teste.membro('bob.re@teste.invalid', 'bob.rea');
  v_cris := teste.membro('cris.re@teste.invalid', 'cris.rea');
  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Post da Ana');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.comentar(v_c1, v_p1, 'Comentário do Bob');
  perform teste.voltar();

  -- Anônimo não faz nada.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.reagir_post(%L, 'riso')$q$, v_p1), 'permission denied');
  perform teste.erro(format($q$select public.reagir_comentario(%L, 'riso')$q$, v_c1), 'permission denied');
  perform teste.erro(format($q$select * from public.reacoes_de_posts(array[%L]::uuid[])$q$, v_p1), 'permission denied');
  perform teste.erro($$select * from public.comentario_reacao$$, 'permission denied');
  perform teste.voltar();

  -- Membro comum: sem acesso direto à tabela.
  perform teste.como(v_bob);
  perform teste.erro($$select * from public.comentario_reacao$$, 'permission denied');
  perform teste.erro(format($q$insert into public.comentario_reacao (comentario_id, perfil_id, reacao) values (%L, auth.uid(), 'riso')$q$, v_c1), 'permission denied');

  -- Post: curtir (padrão) e reagir/trocar.
  perform teste.ok(public.curtir(v_p1) = 1, 'curtir conta 1');
  perform teste.voltar();
  perform teste.ok((select reacao = 'coracao' from public.curtida where post_id = v_p1 and perfil_id = v_bob), 'curtir = coração');
  perform teste.como(v_bob);
  perform teste.ok(public.reagir_post(v_p1, 'riso') = 1, 'trocar a reação não muda o total');
  perform teste.ok(public.curtir(v_p1) = 1, 'curtir de novo não sobrescreve nem soma');
  perform teste.voltar();
  perform teste.ok((select reacao = 'riso' from public.curtida where post_id = v_p1 and perfil_id = v_bob), 'curtir não sobrescreve a reação escolhida');
  perform teste.como(v_cris);
  perform teste.ok(public.reagir_post(v_p1, 'fogo') = 2, 'segunda pessoa soma');
  perform teste.erro(format($q$select public.reagir_post(%L, 'invalida')$q$, v_p1), 'reacao_invalida');
  perform teste.erro(format($q$select public.reagir_post(%L, null)$q$, v_p1), 'reacao_invalida|violates not-null');  -- hoje cai no NOT NULL (reacao_ok(null) é nulo); ver seguranca.md, ticket 27
  perform teste.erro($$select public.reagir_post(gen_random_uuid(), 'riso')$$, 'post_nao_encontrado');
  perform teste.ok((select count(*) = 2 from public.reacoes_de_posts(array[v_p1])), 'duas reações distintas');
  perform teste.ok((select minha from public.reacoes_de_posts(array[v_p1]) where reacao = 'fogo'), 'minha = fogo');
  perform teste.ok((select not minha from public.reacoes_de_posts(array[v_p1]) where reacao = 'riso'), 'riso não é minha');
  perform teste.erro($$select * from public.reacoes_de_posts((select array_agg(gen_random_uuid()) from generate_series(1, 51)))$$, 'pedido_invalido');
  perform public.descurtir(v_p1);
  perform teste.ok(not exists (select 1 from public.reacoes_de_posts(array[v_p1]) where reacao = 'fogo'), 'descurtir remove a reação');
  perform teste.voltar();
  perform teste.ok((select curtidas_total = 1 from public.post where id = v_p1), 'total volta a 1');

  -- Comentário: reagir, trocar, remover, ver contagem.
  perform teste.como(v_cris);
  perform public.reagir_comentario(v_c1, 'surpresa');
  perform public.reagir_comentario(v_c1, 'joia');
  perform teste.ok((select count(*) = 1 and bool_or(reacao = 'joia') and bool_or(minha) from public.reacoes_de_comentarios(array[v_c1])), 'trocar mantém uma por pessoa');
  perform teste.erro(format($q$select public.reagir_comentario(%L, 'x')$q$, v_c1), 'reacao_invalida');
  perform teste.erro($$select public.reagir_comentario(gen_random_uuid(), 'riso')$$, 'comentario_nao_encontrado');
  perform public.remover_reacao_comentario(v_c1);
  perform teste.ok(not exists (select 1 from public.reacoes_de_comentarios(array[v_c1])), 'remover reação');
  perform public.reagir_comentario(v_c1, 'riso');
  perform teste.voltar();

  -- Comentário removido ou post removido: reação some e não dá para reagir.
  perform teste.como(v_bob);
  perform public.remover_comentario(v_c1);
  perform teste.erro(format($q$select public.reagir_comentario(%L, 'riso')$q$, v_c1), 'comentario_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok(not exists (select 1 from public.reacoes_de_comentarios(array[v_c1])), 'comentário removido não aparece');
  perform teste.voltar();

  -- Suspenso não reage.
  update public.perfil set status = 'suspenso' where id = v_cris;
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.reagir_post(%L, 'riso')$q$, v_p1), 'sem_permissao');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
