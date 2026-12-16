-- Testes SQL das figurinhas (ticket 28). Rode em transação revertida (dev); termina com rollback e imprime TESTES_OK.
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
  v_ana uuid; v_bob uuid; v_admin uuid;
  v_p1 uuid := gen_random_uuid(); v_c1 uuid := gen_random_uuid(); v_c2 uuid := gen_random_uuid();
  v_h1 text := repeat('a', 64); v_h2 text := repeat('b', 64); v_h3 text := repeat('c', 64);
  v_f1 uuid; v_f2 uuid; v_f3 uuid;
begin
  v_ana := teste.membro('ana.fg@teste.invalid', 'ana.fig');
  v_bob := teste.membro('bob.fg@teste.invalid', 'bob.fig');
  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Post da Ana');
  perform teste.voltar();

  -- Arquivos "enviados" ao bucket (metadata.size é o que a função confere).
  insert into storage.objects (bucket_id, name, owner_id, metadata) values
    ('figurinhas', v_h1 || '.webp', v_ana::text, '{"size": 50000}'),
    ('figurinhas', v_h2 || '.webp', v_bob::text, '{"size": 300000}'),
    ('figurinhas', v_h3 || '.webp', v_bob::text, '{"size": 200000}');

  -- Anônimo não faz nada.
  perform teste.como_anonimo();
  perform teste.erro($$select public.figurinha_por_hash(repeat('a', 64))$$, 'permission denied');
  perform teste.erro($$select public.registrar_figurinha(repeat('a', 64), false)$$, 'permission denied');
  perform teste.erro($$select * from public.listar_figurinhas()$$, 'permission denied');
  perform teste.erro($$select * from public.figurinha$$, 'permission denied');
  perform teste.voltar();

  -- Membro: escrita direta bloqueada; hash e tamanho validados.
  perform teste.como(v_ana);
  perform teste.erro($$insert into public.figurinha (hash, bytes) values (repeat('d', 64), 10)$$, 'row-level security|permission denied');
  perform teste.erro($$select public.registrar_figurinha('zzz', false)$$, 'figurinha_invalida');
  perform teste.erro($$select public.registrar_figurinha(null, false)$$, 'figurinha_invalida');
  perform teste.erro($$select public.registrar_figurinha(repeat('e', 64), false)$$, 'figurinha_invalida');  -- arquivo não enviado
  perform teste.erro(format($q$select public.registrar_figurinha(%L, false)$q$, v_h2), 'figurinha_invalida');  -- 300 KB estática: grande demais
  perform teste.ok(public.figurinha_por_hash(v_h1) is null, 'ainda não existe');
  v_f1 := public.registrar_figurinha(v_h1, false);
  perform teste.ok(v_f1 is not null, 'registrou');
  perform teste.ok(public.figurinha_por_hash(v_h1) = v_f1, 'achou por hash');
  perform teste.ok(public.registrar_figurinha(v_h1, false) = v_f1, 'mesmo conteúdo reutiliza a mesma figurinha');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.figurinha where hash = v_h1) = 1, 'sem duplicata no banco');  -- como dono: o membro não lê a tabela

  -- Biblioteca comum: Bob vê a da Ana, cria a dele (animada até 500 KB) e "minhas" filtra.
  perform teste.como(v_bob);
  perform teste.ok(public.registrar_figurinha(v_h1, false) = v_f1, 'Bob reutiliza a figurinha da Ana');
  v_f2 := public.registrar_figurinha(v_h2, true);
  perform teste.ok((select count(*) = 2 from public.listar_figurinhas() where id in (v_f1, v_f2)), 'biblioteca comum tem as duas');
  perform teste.ok((select count(*) = 1 and bool_and(minha) from public.listar_figurinhas(true) where id in (v_f1, v_f2)), 'minhas = só a do Bob');
  perform teste.ok((select path = v_h2 || '.webp' from public.listar_figurinhas(true) where id = v_f2), 'path vem do hash');
  perform teste.voltar();

  -- Comentar com figurinha (e só com figurinha).
  perform teste.como(v_bob);
  perform public.comentar(v_c1, v_p1, '', null, v_f1);
  perform public.comentar(v_c2, v_p1, 'com texto', null, v_f2);
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, '', null, null)$q$, v_p1), 'comentario_vazio');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', null, gen_random_uuid())$q$, v_p1), 'figurinha_nao_encontrada');
  perform teste.ok((select figurinha_path = v_h1 || '.webp' and texto = '' from public.listar_comentarios(v_p1) where id = v_c1), 'lista traz a figurinha');
  perform teste.ok((select figurinha_animada from public.listar_comentarios(v_p1) where id = v_c2), 'animada vem marcada');
  perform teste.voltar();

  -- Admin remove: some dos comentários, não dá para reutilizar o mesmo conteúdo, fica auditado.
  v_admin := teste.membro('adm.fg@teste.invalid', 'adm.fig');
  update public.perfil set papel = 'admin' where id = v_admin;
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.admin_remover_figurinha(%L, 'motivo teste')$q$, v_f1), 'sem_permissao|acao_nao_permitida|permission');
  perform teste.voltar();
  perform teste.como(v_admin, 'aal2');  -- funções de admin exigem 2FA
  perform public.admin_remover_figurinha(v_f1, 'conteúdo impróprio');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select figurinha_path is null and figurinha_id = v_f1 from public.listar_comentarios(v_p1) where id = v_c1), 'removida: sem path, comentário continua');
  perform teste.erro(format($q$select public.registrar_figurinha(%L, false)$q$, v_h1), 'figurinha_indisponivel');
  perform teste.erro(format($q$select public.figurinha_por_hash(%L)$q$, v_h1), 'figurinha_indisponivel');
  perform teste.erro(format($q$select public.comentar(gen_random_uuid(), %L, 'x', null, %L)$q$, v_p1, v_f1), 'figurinha_nao_encontrada');
  perform teste.voltar();
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'figurinha_removida_admin' and alvo_id = v_f1::text), 'auditado');

  -- Som da figurinha (ticket 29): identidade = imagem + som; mesma imagem muda e com som coexistem.
  insert into storage.objects (bucket_id, name, owner_id, metadata) values
    ('figurinhas', 'som/' || repeat('1', 64) || '.m4a', v_ana::text, '{"size": 9000}'),
    ('figurinhas', 'som/' || repeat('2', 64) || '.ogg', v_ana::text, '{"size": 50000}');
  perform teste.como(v_ana);
  v_f3 := public.registrar_figurinha(v_h3, true, repeat('1', 64), 'm4a');
  perform teste.ok(v_f3 is not null and v_f3 <> v_f1 and v_f3 <> v_f2, 'figurinha com som é outra identidade');
  perform teste.ok(public.registrar_figurinha(v_h3, true, repeat('1', 64), 'm4a') = v_f3, 'mesmo par imagem+som reaproveita');
  perform teste.ok(public.figurinha_por_hash(v_h3, repeat('1', 64)) = v_f3, 'achou por imagem+som');
  perform teste.ok(public.figurinha_por_hash(v_h3) is null, 'a versão muda da mesma imagem ainda não existe');
  perform teste.ok((select som_path = 'som/' || repeat('1', 64) || '.m4a' from public.listar_figurinhas() where id = v_f3), 'lista traz o som');
  perform teste.erro(format($q$select public.registrar_figurinha(%L, true, %L, 'ogg')$q$, v_h3, repeat('2', 64)), 'figurinha_invalida');  -- 50 KB: grande demais
  perform teste.erro(format($q$select public.registrar_figurinha(%L, true, %L, null)$q$, v_h3, repeat('1', 64)), 'figurinha_invalida');  -- hash sem extensão
  perform teste.erro(format($q$select public.registrar_figurinha(%L, true, %L, 'exe')$q$, v_h3, repeat('1', 64)), 'figurinha_invalida');
  perform teste.erro(format($q$select public.registrar_figurinha(%L, true, %L, 'm4a')$q$, v_h3, repeat('9', 64)), 'figurinha_invalida');  -- som não enviado
  perform teste.voltar();

  -- Membro suspenso não usa a biblioteca.
  update public.perfil set status = 'suspenso' where id = v_bob;
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.registrar_figurinha(%L, false)$q$, v_h2), 'sem_permissao');
  perform teste.ok(not exists (select 1 from public.listar_figurinhas()), 'suspenso não vê a biblioteca');
  perform teste.voltar();

  -- Regressão: a policy de SELECT do Storage lê public.figurinha; sem a concessão, todo o Storage falhava.
  perform teste.como(v_ana);
  perform teste.ok(teste.contar('select 1 from storage.objects where bucket_id = ''posts''') >= 0, 'storage.objects legível para membro');
  perform teste.erro('select hash from public.figurinha', 'permission denied');
  perform teste.voltar();

  -- Regressão (upload): o dono lê o próprio arquivo ainda não registrado; outro membro e anônimo não.
  insert into storage.objects (bucket_id, name, owner_id, metadata) values
    ('figurinhas', repeat('e', 64) || '.webp', v_ana::text, '{"size": 1000}'::jsonb);
  perform teste.como(v_ana);
  perform teste.ok(teste.contar(format('select 1 from storage.objects where bucket_id = ''figurinhas'' and name = %L', repeat('e', 64) || '.webp')) = 1,
    'dono lê o próprio upload antes do registro');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.ok(teste.contar('select 1 from storage.objects where bucket_id = ''figurinhas''') = 0, 'anônimo não lê figurinhas');
  perform teste.voltar();

  -- Regressão (ticket 33): o INSERT feito COMO membro (não como superusuário) passava por "infinite recursion detected
  -- in policy for relation objects" porque a cota era contada dentro da policy. Agora a cota é a função definer.
  perform teste.como(v_ana);
  insert into storage.objects (bucket_id, name, owner_id, metadata)
    values ('figurinhas', repeat('f', 64) || '.webp', v_ana::text, '{"size": 1000}'::jsonb);
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('figurinhas', %L, %L)$q$,
    'nome-invalido.webp', v_ana::text), 'row-level security');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('figurinhas', %L, null)$q$,
    repeat('9', 64) || '.webp'), 'permission denied|row-level security');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
