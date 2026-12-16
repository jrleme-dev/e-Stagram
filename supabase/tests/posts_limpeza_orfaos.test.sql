-- Teste SQL da limpeza de arquivos órfãos do balde posts. Transação revertida; imprime TESTES_OK.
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
  ana uuid; v_post uuid := gen_random_uuid();
  v_orfao text; v_recente text; v_em_uso text; v_removido text;
  a boolean; b boolean; c boolean; d boolean;
begin
  ana := teste.membro('ana-limpeza@teste.local', 'ana.limpeza');
  v_orfao := ana::text || '/' || gen_random_uuid()::text || '.webp';
  v_recente := ana::text || '/' || gen_random_uuid()::text || '.webp';
  v_em_uso := ana::text || '/' || gen_random_uuid()::text || '.webp';
  v_removido := ana::text || '/' || gen_random_uuid()::text || '.webp';
  insert into storage.objects (bucket_id, name, owner_id, metadata, created_at) values
    ('posts', v_orfao, ana::text, '{"size":100}', now() - interval '2 hours'),
    ('posts', v_recente, ana::text, '{"size":100}', now() - interval '5 minutes'),
    ('posts', v_em_uso, ana::text, '{"size":100}', now() - interval '2 hours'),
    ('posts', v_removido, ana::text, '{"size":100}', now() - interval '2 hours');
  insert into public.post (id, autor_id, texto) values (v_post, ana, 'x');
  insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura) values (v_post, 0, v_em_uso, 10, 10);
  -- post removido de forma lógica continua com a linha da imagem: o arquivo NÃO é órfão
  insert into public.post (id, autor_id, texto, removido_em) values (gen_random_uuid(), ana, 'y', now());
  insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura)
    select id, 0, v_removido, 10, 10 from public.post where texto = 'y' and autor_id = ana;

  perform teste.como_anonimo();
  perform teste.erro('select * from public.posts_arquivos_para_limpar(10)', 'permission denied');
  perform teste.voltar();
  perform teste.como(ana);
  perform teste.erro('select * from public.posts_arquivos_para_limpar(10)', 'permission denied');
  perform teste.voltar();

  perform set_config('role', 'service_role', true);
  select coalesce(bool_or(caminho = v_orfao), false), coalesce(bool_or(caminho = v_recente), false),
         coalesce(bool_or(caminho = v_em_uso), false), coalesce(bool_or(caminho = v_removido), false)
    into a, b, c, d from public.posts_arquivos_para_limpar(500);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(a, 'arquivo sem imagem de post e antigo entra na limpeza');
  perform teste.ok(not b, 'arquivo recente (publicação em andamento) não entra');
  perform teste.ok(not c, 'arquivo de post publicado não entra');
  perform teste.ok(not d, 'arquivo de post removido de forma lógica não entra');
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
