-- Testes SQL das respostas a comentários (ticket 23). Rode em transação revertida (dev); termina com rollback e imprime TESTES_OK.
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
  v_ana uuid; v_bob uuid; v_cris uuid; v_eve uuid;
  v_p1 uuid := gen_random_uuid(); v_p2 uuid := gen_random_uuid();
  v_c1 uuid := gen_random_uuid(); v_r1 uuid := gen_random_uuid(); v_r2 uuid := gen_random_uuid(); v_r3 uuid := gen_random_uuid();
  v_outro uuid := gen_random_uuid();
begin
  v_ana := teste.membro('ana.r@teste.invalid', 'ana.res');
  v_bob := teste.membro('bob.r@teste.invalid', 'bob.res');
  v_cris := teste.membro('cris.r@teste.invalid', 'cris.res');
  v_eve := teste.membro('eve.r@teste.invalid', 'eve.res');

  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Post da Ana');
  perform public.publicar_post(v_p2, 'Outro post da Ana');
  perform teste.voltar();

  -- Bob comenta no post da Ana; Cris responde ao comentário do Bob.
  perform teste.como(v_bob);
  perform public.comentar(v_c1, v_p1, 'Comentário do Bob');
  perform public.comentar(v_outro, v_p2, 'Comentário em outro post');
  perform teste.voltar();
  update public.notificacao set lida_em = now();

  perform teste.como(v_cris);
  perform public.comentar(v_r1, v_p1, 'Resposta da Cris', v_c1);
  perform teste.voltar();
  perform teste.ok((select resposta_a = v_c1 from public.comentario where id = v_r1), 'resposta aponta para o comentário');
  perform teste.ok((select comentarios_total = 2 from public.post where id = v_p1), 'resposta conta no total do post');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'resposta' and ator_id = v_cris and comentario_id = v_r1),
                   'autor do comentário é notificado da resposta');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'comentario' and ator_id = v_cris),
                   'autora do post também é notificada');

  -- Responder à resposta anexa à raiz (um só nível).
  perform teste.como(v_bob);
  perform public.comentar(v_r2, v_p1, 'Bob responde à Cris', v_r1);
  perform teste.voltar();
  perform teste.ok((select resposta_a = v_c1 from public.comentario where id = v_r2), 'resposta de resposta vai para a raiz');
  -- Responder a uma resposta: o aviso vai para o autor da resposta respondida (Cris) E para o autor da raiz (Bob, que é quem
  -- respondeu, então não se avisa a si mesmo). Migration 20261216260000 (pedido do dono em 16/12/2026).
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_cris and tipo = 'resposta' and ator_id = v_bob and comentario_id = v_r2),
                   'autora da resposta respondida é notificada');
  perform teste.ok((select em_resposta_a = v_r1 from public.comentario where id = v_r2), 'guarda o comentário realmente respondido');

  -- Quando o autor do post é o mesmo do comentário respondido: só uma notificação (resposta).
  perform teste.como(v_ana);
  perform public.comentar(v_r3, v_p1, 'Ana responde à Cris', v_r1);
  perform teste.voltar();
  perform teste.como(v_cris);
  perform public.comentar(gen_random_uuid(), v_p1, 'Cris responde ao comentário da Ana', v_r3);
  perform teste.voltar();
  perform teste.ok((select count(*) = 0 from public.notificacao where destinatario_id = v_ana and tipo = 'comentario' and lida_em is null and comentario_id in
                     (select id from public.comentario where resposta_a = v_c1 and autor_id = v_cris and texto like 'Cris responde%')),
                   'quem é autor do post e do comentário respondido não recebe duas notificações');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'resposta' and ator_id = v_cris),
                   'Ana (autora do post e da resposta respondida) recebe um aviso de resposta');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'resposta' and ator_id = v_cris),
                   'no máximo um aviso de resposta não lido por par (Cris -> Bob), mesmo com duas respostas');

  -- Responder a si mesmo não notifica.
  perform teste.como(v_bob);
  perform public.comentar(gen_random_uuid(), v_p1, 'Bob responde ao próprio comentário', v_c1);
  perform teste.voltar();
  perform teste.ok((select count(*) = 0 from public.notificacao where destinatario_id = v_bob and ator_id = v_bob), 'responder a si mesmo não notifica');

  -- Validações: outro post, inexistente, removido, nulo, texto inválido (sem enumeração: mesma mensagem).
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', %L)$q$, v_p1, v_outro), 'comentario_nao_encontrado');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', gen_random_uuid())$q$, v_p1), 'comentario_nao_encontrado');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, '   ', %L)$q$, v_p1, v_c1), 'comentario_vazio');
  perform teste.voltar();

  -- Listagem: primeiro nível com contagem de respostas; respostas por listar_respostas, paginadas.
  perform teste.como(v_eve);
  perform teste.ok((select count(*) = 1 from public.listar_comentarios(v_p1) where id = v_c1) , 'comentário de primeiro nível listado');
  perform teste.ok(not exists (select 1 from public.listar_comentarios(v_p1) where id in (v_r1, v_r2)), 'respostas não aparecem no primeiro nível');
  perform teste.ok((select respostas = 5 from public.listar_comentarios(v_p1) where id = v_c1), 'contagem de respostas');
  perform teste.ok((select count(*) = 5 from public.listar_respostas(v_c1, null, null, 50)), 'listar_respostas devolve as respostas');
  perform teste.ok((select count(*) = 2 from public.listar_respostas(v_c1, null, null, 2)), 'limite de página das respostas');
  perform teste.ok((select eh_meu = false from public.listar_respostas(v_c1) limit 1), 'eh_meu falso para outra pessoa');
  perform teste.voltar();

  -- Anônimo não lista nem comenta.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select * from public.listar_respostas(%L)$q$, v_c1), 'permission denied');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', %L)$q$, v_p1, v_c1), 'permission denied');
  perform teste.voltar();

  -- Remover o comentário remove as respostas, ajusta o contador e apaga as notificações delas.
  perform teste.como(v_bob);
  perform public.remover_comentario(v_c1);
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.comentario where resposta_a = v_c1 and removido_em is null), 'respostas removidas junto');
  perform teste.ok((select comentarios_total = 0 from public.post where id = v_p1), 'contador volta a zero');
  perform teste.ok(not exists (select 1 from public.notificacao where tipo = 'resposta' and ator_id in (v_ana, v_bob, v_cris, v_eve)), 'notificações de resposta apagadas');
  perform teste.como(v_eve);
  perform teste.ok(not exists (select 1 from public.listar_respostas(v_c1)), 'respostas de comentário removido somem');
  perform teste.voltar();

  -- Autor suspenso não responde.
  update public.perfil set status = 'suspenso' where id = v_cris;
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', %L)$q$, v_p2, v_outro), 'sem_permissao');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
