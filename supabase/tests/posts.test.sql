-- Testes SQL da fatia 3 (posts, imagens, seguidores, storage). Rode em transação revertida:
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

-- Simula o upload feito pela API de Storage (como superusuário).
create function teste.arquivo(p_uid uuid, p_post uuid, p_pos int, p_tam bigint default 1000) returns text language plpgsql as $$
declare v_path text := p_uid::text || '/' || p_post::text || '/' || p_pos::text || '.webp';
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('posts', v_path, p_uid::text, jsonb_build_object('size', p_tam, 'mimetype', 'image/webp'));
  return v_path;
end $$;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cris uuid;
  v_p1 uuid := gen_random_uuid(); v_p2 uuid := gen_random_uuid(); v_p3 uuid := gen_random_uuid();
  v_img jsonb; v_path text; v_n bigint; v_res jsonb; v_ids uuid[]; v_cursor_em timestamptz; v_cursor_id uuid;
begin
  v_ana := teste.membro('ana.p@teste.invalid', 'ana.post');
  v_bob := teste.membro('bob.p@teste.invalid', 'bob.post');
  v_cris := teste.membro('cris.p@teste.invalid', 'cris.post');

  -- ===== Publicar (texto) =====
  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, E'  Olá, mundo!\r\nSegunda linha  ');
  perform teste.voltar();
  perform teste.ok((select texto = E'Olá, mundo!\nSegunda linha' and editado_em is null from public.post where id = v_p1), 'texto normalizado (trim e quebra de linha)');

  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.publicar_post(%L, repeat('a', 281))$q$, gen_random_uuid()), 'texto_invalido');
  perform teste.ok((public.publicar_post(gen_random_uuid(), repeat('😀', 280))) ? 'id', '280 emojis (pontos de código) cabem');
  perform teste.erro(format($q$select public.publicar_post(%L, repeat('😀', 281))$q$, gen_random_uuid()), 'texto_invalido');
  perform teste.erro(format($q$select public.publicar_post(%L, E'oi\x07 tchau')$q$, gen_random_uuid()), 'texto_invalido');
  perform teste.erro(format($q$select public.publicar_post(%L, '   ')$q$, gen_random_uuid()), 'post_vazio');
  perform teste.erro(format($q$select public.publicar_post(%L, null)$q$, gen_random_uuid()), 'post_vazio');
  perform teste.erro(format($q$select public.publicar_post(%L, 'repetido')$q$, v_p1), 'duplicate key');
  perform teste.erro($$select public.publicar_post(null, 'x')$$, 'post_invalido');
  perform teste.voltar();

  -- ===== Publicar (imagens) =====
  v_path := teste.arquivo(v_ana, v_p2, 0);
  perform teste.como(v_ana);
  perform public.publicar_post(v_p2, '', jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 800, 'altura', 600, 'alt', '  Uma foto  ')));
  perform teste.voltar();
  perform teste.ok((select texto_alt = 'Uma foto' and largura = 800 and posicao = 0 from public.post_imagem where post_id = v_p2), 'post só com imagem; alt normalizado');

  perform teste.como(v_ana);
  -- caminho de outro autor / outro post / posição errada / extensão errada
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', %L::jsonb)$q$, gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('path', v_bob::text || '/' || v_p3::text || '/0.webp', 'largura', 10, 'altura', 10))), 'imagens_invalidas');
  perform teste.voltar();
  v_path := teste.arquivo(v_ana, v_p3, 1);
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', %L::jsonb)$q$, v_p3,
    jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 10, 'altura', 10))), 'imagens_invalidas'); -- posição 1 na vaga 0
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', %L::jsonb)$q$, v_p3,
    jsonb_build_array(jsonb_build_object('path', v_ana::text || '/' || v_p3::text || '/0.webp', 'largura', 10, 'altura', 10))), 'imagens_invalidas'); -- arquivo não existe
  perform teste.voltar();
  v_path := teste.arquivo(v_ana, v_p3, 0, 6000000);
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', %L::jsonb)$q$, v_p3,
    jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 10, 'altura', 10))), 'imagens_invalidas'); -- > 5 MB
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', %L::jsonb)$q$, v_p3,
    jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 1700, 'altura', 10))), 'imagens_invalidas');
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', '[1,2,3,4,5]'::jsonb)$q$, v_p3), 'imagens_invalidas');
  perform teste.erro(format($q$select public.publicar_post(%L, 'x', '{"a":1}'::jsonb)$q$, v_p3), 'imagens_invalidas');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.post where id = v_p3), 'falha na validação não deixa post pela metade');

  -- 4 imagens
  declare v_q uuid := gen_random_uuid(); v_arr jsonb := '[]'::jsonb;
  begin
    for i in 0..3 loop
      v_arr := v_arr || jsonb_build_array(jsonb_build_object('path', teste.arquivo(v_ana, v_q, i), 'largura', 100, 'altura', 100));
    end loop;
    perform teste.como(v_ana);
    perform public.publicar_post(v_q, 'quatro', v_arr);
    perform teste.voltar();
    perform teste.ok((select count(*) = 4 from public.post_imagem where post_id = v_q), '4 imagens aceitas');
  end;

  -- ===== RLS: tabelas =====
  perform teste.como_anonimo();
  perform teste.erro($$select * from public.post$$, 'permission denied');
  perform teste.erro($$select * from public.post_imagem$$, 'permission denied');
  perform teste.erro($$select * from public.seguidor$$, 'permission denied');
  perform teste.erro($$select * from public.feed_posts('geral')$$, 'permission denied');
  perform teste.erro($$select public.publicar_post(gen_random_uuid(), 'x')$$, 'permission denied');
  perform teste.voltar();

  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.post$$) = 4, 'membro vê os posts dos outros (4: texto, emoji, só imagem, quatro)');
  perform teste.erro($$insert into public.post (autor_id, texto) values (auth.uid(), 'direto')$$, 'permission denied');
  perform teste.erro($$update public.post set texto = 'hack'$$, 'permission denied');
  perform teste.erro($$delete from public.post$$, 'permission denied');
  perform teste.erro($$insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura) values (gen_random_uuid(), 0, 'x/y/z.webp', 1, 1)$$, 'permission denied');
  perform teste.erro($$insert into public.seguidor values (auth.uid(), gen_random_uuid())$$, 'permission denied');
  perform teste.erro(format($q$select public.editar_post(%L, 'invasão')$q$, v_p1), 'post_nao_encontrado'); -- IDOR
  perform teste.erro(format($q$select public.remover_post(%L)$q$, v_p1), 'post_nao_encontrado');         -- IDOR
  perform teste.voltar();

  -- ===== Feed: geral, seguindo, cursor =====
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.feed_posts('geral')$$) = 4, 'geral lista tudo');
  perform teste.ok(teste.contar($$select * from public.feed_posts('seguindo')$$) = 0, 'seguindo vazio sem seguir ninguém');
  perform teste.erro($$select public.seguir(auth.uid())$$, 'seguir_si_mesmo');
  perform teste.erro($$select public.seguir(gen_random_uuid())$$, 'perfil_nao_encontrado');
  perform public.seguir(v_ana);
  perform public.seguir(v_ana); -- idempotente
  perform teste.ok(teste.contar($$select * from public.feed_posts('seguindo')$$) = 4, 'seguindo mostra quem sigo');
  perform teste.ok(teste.contar($$select * from public.feed_posts('seguindo', null, null, null, null, 2)$$) = 2, 'limite');
  perform teste.ok(teste.contar($$select * from public.feed_posts('qualquer')$$) = 0, 'aba inválida não retorna nada');
  perform teste.ok(teste.contar($$select * from public.feed_posts('perfil')$$) = 0, 'perfil exige autor');
  perform teste.ok(teste.contar(format($q$select * from public.feed_posts('perfil', %L)$q$, v_ana)) = 4, 'perfil do autor');
  perform teste.ok(teste.contar(format($q$select * from public.feed_posts('detalhe', null, %L)$q$, v_p1)) = 1, 'detalhe');
  -- cursor: duas páginas de 2 sem repetir
  select array_agg(id), min(criado_em) into v_ids, v_cursor_em from public.feed_posts('geral', null, null, null, null, 2);
  select id, criado_em into v_cursor_id, v_cursor_em from (select * from public.feed_posts('geral', null, null, null, null, 2) order by criado_em asc, id asc limit 1) t;
  perform teste.ok(not exists (
    select 1 from public.feed_posts('geral', null, null, v_cursor_em, v_cursor_id, 10) f where f.id = any (v_ids)), 'cursor não repete');
  perform teste.ok(teste.contar(format($q$select * from public.feed_posts('geral', null, null, %L, %L, 10)$q$, v_cursor_em, v_cursor_id)) = 2, 'segunda página tem o resto');
  perform public.deixar_de_seguir(v_ana);
  perform teste.ok(teste.contar($$select * from public.feed_posts('seguindo')$$) = 0, 'deixar de seguir');
  -- Seguindo inclui os próprios posts
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(teste.contar($$select * from public.feed_posts('seguindo')$$) = 4, 'seguindo inclui o próprio autor');
  perform teste.ok((select bool_and(eh_meu) from public.feed_posts('geral')), 'eh_meu');
  perform teste.voltar();

  -- ===== Posts novos =====
  perform teste.como(v_bob);
  perform teste.ok(public.posts_novos('geral', now() - interval '1 day') = 4, 'posts_novos conta os dos outros');
  perform teste.ok(public.posts_novos('seguindo', now() - interval '1 day') = 0, 'posts_novos seguindo');
  perform teste.ok(public.posts_novos('geral', now() + interval '1 day') = 0, 'posts_novos futuro');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(public.posts_novos('geral', now() - interval '1 day') = 0, 'posts_novos ignora os meus');
  perform teste.voltar();

  -- ===== Editar =====
  perform teste.como(v_ana);
  perform public.editar_post(v_p1, 'Texto novo');
  perform public.editar_post(v_p1, 'Texto novo'); -- sem mudança: não remarca
  perform teste.erro(format($q$select public.editar_post(%L, repeat('a', 281))$q$, v_p1), 'texto_invalido');
  perform teste.erro(format($q$select public.editar_post(%L, '')$q$, v_p1), 'post_vazio');
  perform public.editar_post(v_p2, ''); -- post com imagem pode ficar sem texto
  perform teste.voltar();
  perform teste.ok((select texto = 'Texto novo' and editado_em is not null from public.post where id = v_p1), 'editado e marcado');
  perform teste.ok((select editado_em is null from public.post where id = v_p2), 'sem mudança de texto não marca editado');
  update public.post set criado_em = now() - interval '31 minutes' where id = v_p1;
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.editar_post(%L, 'tarde demais')$q$, v_p1), 'janela_expirada');
  perform teste.voltar();
  update public.post set criado_em = now() - interval '29 minutes' where id = v_p1;
  perform teste.como(v_ana);
  perform public.editar_post(v_p1, 'ainda dá');
  perform teste.voltar();

  -- ===== Suspensão =====
  update public.perfil set status = 'suspenso' where id = v_cris;
  perform teste.como(v_cris);
  perform teste.ok(teste.contar($$select * from public.post$$) = 0, 'suspenso não lê posts');
  perform teste.erro(format($q$select public.publicar_post(%L, 'x')$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro($$select public.seguir(gen_random_uuid())$$, 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.seguir(%L)$q$, v_cris), 'perfil_nao_encontrado');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = v_cris;
  v_path := teste.arquivo(v_cris, gen_random_uuid(), 0);
  perform teste.como(v_cris);
  perform public.publicar_post(gen_random_uuid(), 'post da cris');
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_cris;
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.post where texto = 'post da cris'$$) = 0, 'post de autor suspenso some');
  perform teste.ok(teste.contar($$select * from public.feed_posts('geral') where texto = 'post da cris'$$) = 0, 'feed oculta autor suspenso');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = v_cris;

  -- ===== Remover (exclusão lógica) =====
  perform teste.como(v_ana);
  perform public.remover_post(v_p1);
  perform teste.erro(format($q$select public.remover_post(%L)$q$, v_p1), 'post_nao_encontrado');
  perform teste.erro(format($q$select public.editar_post(%L, 'x')$q$, v_p1), 'post_nao_encontrado');
  perform teste.ok(teste.contar(format($q$select * from public.post where id = %L$q$, v_p1)) = 0, 'removido some para o autor');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(teste.contar(format($q$select * from public.feed_posts('geral') where id = %L$q$, v_p1)) = 0, 'removido some do feed');
  perform teste.voltar();
  perform teste.ok((select removido_em is not null and removido_por = v_ana from public.post where id = v_p1), 'linha preservada (exclusão lógica)');

  -- ===== Storage: políticas =====
  perform teste.como(v_ana);
  perform teste.ok(teste.contar($$select * from storage.objects where bucket_id = 'posts'$$) = 5,
    'ana lê só as 5 imagens de posts visíveis (órfãos ficam ilegíveis)');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from storage.objects where bucket_id = 'posts'$$) = 5, 'outro membro lê imagens de posts visíveis');
  -- subir na pasta de outra pessoa
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('posts', %L, %L, '{"size":10}')$q$,
    v_ana::text || '/' || gen_random_uuid()::text || '/0.webp', v_bob::text), 'row-level security');
  -- subir na própria pasta
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('posts', v_bob::text || '/' || gen_random_uuid()::text || '/0.webp', v_bob::text, '{"size":10}');
  -- outro bucket não vale
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('avatars', %L, %L, '{"size":10}')$q$,
    v_bob::text || '/x.webp', v_bob::text), 'row-level security');
  -- arquivo próprio sem post: não consegue nem ler (só lê imagem de post visível), mas consegue apagar
  perform teste.ok(teste.contar(format($q$select * from storage.objects where bucket_id = 'posts' and name like %L$q$, v_bob::text || '/%')) = 0,
    'arquivo órfão não é legível');
  with apagados as (delete from storage.objects where bucket_id = 'posts' and name like v_bob::text || '/%' returning 1)
  select count(*) into v_n from apagados;
  perform teste.ok(v_n = 1, 'dono apaga o próprio arquivo órfão');
  -- apagar arquivo de outra pessoa ou já anexado a post
  with apagados as (delete from storage.objects where bucket_id = 'posts' returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 0, 'ninguém apaga arquivo de outro nem imagem já anexada');
  perform teste.voltar();
  -- anônimo não vê nada
  perform teste.como_anonimo();
  perform teste.ok(teste.contar($$select * from storage.objects where bucket_id = 'posts'$$) = 0, 'anônimo não lê o bucket');
  perform teste.voltar();
  -- post removido: imagem deixa de ser legível
  update public.post set removido_em = now() where id = v_p2;
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from storage.objects where bucket_id = 'posts'$$) = 4, 'imagem de post removido não é legível');
  perform teste.voltar();
  -- teto de envios por hora
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  select 'posts', v_cris::text || '/lote/' || g || '.webp', v_cris::text, '{"size":10}' from generate_series(1, 120) g;
  perform teste.como(v_cris);
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('posts', %L, %L, '{"size":10}')$q$,
    v_cris::text || '/' || gen_random_uuid()::text || '/0.webp', v_cris::text), 'row-level security');
  perform teste.voltar();
  -- bucket é privado e com limites
  perform teste.ok((select not public and file_size_limit = 5242880 and allowed_mime_types = array['image/webp','image/jpeg'] from storage.buckets where id = 'posts'), 'bucket privado com limite e tipos');

  -- ===== Limite de 30 posts por hora (por último: enche a tabela) =====
  perform teste.como(v_bob);
  for i in 1..30 loop
    perform public.publicar_post(gen_random_uuid(), 'post ' || i);
  end loop;
  perform teste.erro(format($q$select public.publicar_post(%L, 'trigésimo primeiro')$q$, gen_random_uuid()), 'limite_posts');
  perform teste.voltar();
  -- outro autor não é afetado; posts antigos (>1h) não contam
  perform teste.como(v_ana);
  perform public.publicar_post(gen_random_uuid(), 'ana ainda pode');
  perform teste.voltar();
  update public.post set criado_em = now() - interval '2 hours' where autor_id = v_bob;
  perform teste.como(v_bob);
  perform public.publicar_post(gen_random_uuid(), 'volta a poder');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
