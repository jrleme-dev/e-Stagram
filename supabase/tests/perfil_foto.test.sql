-- Testes SQL da foto de perfil (fatia 8): bucket avatares, políticas do Storage e RPCs. Transação revertida; imprime TESTES_OK.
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

-- Simula o upload feito pela API de Storage (como superusuário).
create function teste.arquivo_avatar_nome(p_path text, p_uid uuid) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('avatares', p_path, p_uid::text, jsonb_build_object('size', 1000, 'mimetype', 'image/webp'));
end $$;

create function teste.arquivo_avatar(p_uid uuid, p_nome text, p_tam bigint default 20000) returns text language plpgsql as $$
declare v_path text := p_uid::text || '/' || p_nome || '.webp';
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('avatares', v_path, p_uid::text, jsonb_build_object('size', p_tam, 'mimetype', 'image/webp'));
  return v_path;
end $$;

create function teste.enxerga(p_path text) returns bigint language sql stable as $$
  select count(*) from storage.objects where bucket_id = 'avatares' and name = p_path;
$$;
grant execute on function teste.enxerga(text) to anon, authenticated;

create function teste.envia(p_uid uuid, p_path text) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('avatares', p_path, p_uid::text, jsonb_build_object('size', 1000, 'mimetype', 'image/webp'));
end $$;
grant execute on function teste.envia(uuid, text) to authenticated;

do $teste$
declare
  ana uuid; bia uuid; cai uuid;
  p1 text; p2 text; p_bia text; p_rec text; p_uso text; antigo text;
  v_tem_p1 boolean; v_tem_rec boolean; v_tem_uso boolean;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  ana := teste.membro('ana-foto@teste.local', 'ana.foto');
  bia := teste.membro('bia-foto@teste.local', 'bia.foto');
  cai := teste.membro('cai-foto@teste.local', 'cai.foto');
  perform teste.ok((select public from storage.buckets where id = 'avatares') = false, 'bucket avatares é privado');
  perform teste.ok((select file_size_limit from storage.buckets where id = 'avatares') = 204800, 'limite de 200 KB no bucket');

  -- Anônimo não define, não remove, não envia, não lê.
  perform teste.como_anonimo();
  perform teste.erro('select public.definir_avatar(''x'')', 'permission denied');
  perform teste.erro('select public.remover_avatar()', 'permission denied');
  perform teste.erro('select public.avatares_para_limpar(10)', 'permission denied');
  perform teste.voltar();

  -- Membro comum não chama a limpeza (só service_role).
  perform teste.como(ana);
  perform teste.erro('select public.avatares_para_limpar(10)', 'permission denied');

  -- Envio legítimo na própria pasta, com nome no formato certo.
  p1 := ana::text || '/' || gen_random_uuid()::text || '.webp';
  perform teste.envia(ana, p1);
  perform teste.ok(teste.enxerga(p1) = 1, 'dona enxerga a própria foto');

  -- Envio em pasta alheia, nome livre, extensão errada e fora do formato: bloqueados pela política.
  perform teste.erro(format('select teste.envia(%L, %L)', ana, bia::text || '/' || gen_random_uuid()::text || '.webp'), 'row-level security');
  perform teste.erro(format('select teste.envia(%L, %L)', ana, ana::text || '/foto.webp'), 'row-level security');
  perform teste.erro(format('select teste.envia(%L, %L)', ana, ana::text || '/' || gen_random_uuid()::text || '.png'), 'row-level security');
  perform teste.erro(format('select teste.envia(%L, %L)', ana, '../' || ana::text || '/' || gen_random_uuid()::text || '.webp'), 'row-level security');
  perform teste.erro(format('select teste.envia(%L, %L)', ana, ana::text || '/sub/' || gen_random_uuid()::text || '.webp'), 'row-level security');

  -- definir_avatar valida dono, formato e existência.
  perform teste.erro(format('select public.definir_avatar(%L)', bia::text || '/' || gen_random_uuid()::text || '.webp'), 'arquivo_invalido');
  perform teste.erro(format('select public.definir_avatar(%L)', ana::text || '/' || gen_random_uuid()::text || '.webp'), 'arquivo_invalido'); -- não existe
  perform teste.erro('select public.definir_avatar(''lixo'')', 'arquivo_invalido');
  perform teste.erro('select public.definir_avatar(null)', 'arquivo_invalido');
  perform teste.ok((select avatar_path from public.perfil where id = ana) is null, 'nada foi gravado nas tentativas inválidas');

  antigo := public.definir_avatar(p1);
  perform teste.ok(antigo is null, 'primeira foto: sem antiga');
  perform teste.ok((select avatar_path from public.perfil where id = ana) = p1, 'avatar_path gravado');

  -- Troca: devolve o caminho antigo.
  p2 := ana::text || '/' || gen_random_uuid()::text || '.webp';
  perform teste.envia(ana, p2);
  antigo := public.definir_avatar(p2);
  perform teste.ok(antigo = p1, 'troca devolve a foto antiga');

  -- Membro comum NÃO altera avatar_path direto (só select na tabela).
  perform teste.erro(format('update public.perfil set avatar_path = %L where id = %L', p1, ana), 'permission denied');
  perform teste.voltar();

  -- Arquivo grande demais (fora do limite) é recusado pela função.
  perform teste.como(ana);
  perform teste.voltar();
  perform teste.arquivo_avatar(ana, gen_random_uuid()::text, 999999);
  p_bia := (select name from storage.objects where bucket_id = 'avatares' and name like ana::text || '/%' and (metadata ->> 'size')::bigint = 999999);
  perform teste.como(ana);
  perform teste.erro(format('select public.definir_avatar(%L)', p_bia), 'arquivo_invalido');
  perform teste.voltar();

  -- Leitura: outro membro ativo vê a foto EM USO, mas não a antiga nem a de quem não é dono do vínculo.
  perform teste.como(bia);
  perform teste.ok(teste.enxerga(p2) = 1, 'outro membro ativo vê a foto em uso');
  perform teste.ok(teste.enxerga(p1) = 0, 'foto antiga (sem vínculo) não é legível por outros');
  perform teste.erro(format('select teste.envia(%L, %L)', bia, ana::text || '/' || gen_random_uuid()::text || '.webp'), 'row-level security');
  -- IDOR: bia não apaga a foto da ana.
  delete from storage.objects where bucket_id = 'avatares' and name = p2;
  perform teste.voltar();
  perform teste.ok(teste.enxerga(p2) = 1, 'IDOR: a foto da ana continua lá');

  -- Anônimo não lê nada.
  perform teste.como_anonimo();
  perform teste.ok(teste.enxerga(p2) = 0, 'anônimo não enxerga foto');
  perform teste.voltar();

  -- Suspensa: sua foto some para os outros; ela mesma não define nem envia.
  update public.perfil set status = 'suspenso' where id = ana;
  perform teste.como(bia);
  perform teste.ok(teste.enxerga(p2) = 0, 'foto de perfil suspenso não é legível');
  perform teste.voltar();
  perform teste.como(ana);
  perform teste.erro(format('select public.definir_avatar(%L)', p2), 'sem_permissao');
  perform teste.erro('select public.remover_avatar()', 'sem_permissao');
  perform teste.erro(format('select teste.envia(%L, %L)', ana, ana::text || '/' || gen_random_uuid()::text || '.webp'), 'row-level security');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = ana;

  -- Remover devolve o caminho e zera o perfil; a dona apaga o próprio arquivo, e só ele.
  perform teste.como(ana);
  antigo := public.remover_avatar();
  perform teste.ok(antigo = p2, 'remover devolve o caminho em uso');
  perform teste.ok((select avatar_path from public.perfil where id = ana) is null, 'perfil sem foto');
  perform teste.ok(public.remover_avatar() is null, 'remover sem foto devolve null');
  delete from storage.objects where bucket_id = 'avatares' and name = p2;
  perform teste.ok(teste.enxerga(p2) = 0, 'dona apagou o próprio arquivo');
  perform teste.voltar();

  -- Cota de envio: 10 por hora por dono.
  perform teste.como(cai);
  for i in 1..10 loop
    perform teste.envia(cai, cai::text || '/' || gen_random_uuid()::text || '.webp');
  end loop;
  perform teste.erro(format('select teste.envia(%L, %L)', cai, cai::text || '/' || gen_random_uuid()::text || '.webp'), 'row-level security');
  perform teste.voltar();

  -- Limite de ações da RPC: depois de 10 chamadas na hora, nega.
  perform teste.como(bia);
  for i in 1..10 loop perform public.remover_avatar(); end loop;
  perform teste.erro('select public.remover_avatar()', 'limite_acoes');
  perform teste.voltar();

  -- ===== Limpeza (só service_role): sem vínculo e com mais de 1 h =====
  -- p1 é a foto antiga trocada (sem vínculo); p_rec é recente; p_uso está em uso.
  update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'avatares' and name = p1;
  p_rec := ana::text || '/' || gen_random_uuid()::text || '.webp';
  perform teste.arquivo_avatar_nome(p_rec, ana);
  p_uso := ana::text || '/' || gen_random_uuid()::text || '.webp';
  perform teste.arquivo_avatar_nome(p_uso, ana);
  update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'avatares' and name = p_uso;
  perform teste.como(ana);
  perform public.definir_avatar(p_uso);
  perform teste.voltar();
  perform set_config('role', 'service_role', true);
  select coalesce(bool_or(caminho = p1), false), coalesce(bool_or(caminho = p_rec), false), coalesce(bool_or(caminho = p_uso), false)
    into v_tem_p1, v_tem_rec, v_tem_uso from public.avatares_para_limpar(500);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_tem_p1, 'foto sem vínculo e antiga entra na limpeza');
  perform teste.ok(not v_tem_rec, 'foto recente (upload em andamento) não entra');
  perform teste.ok(not v_tem_uso, 'foto em uso não entra, mesmo antiga');

  -- ===== Exclusão de conta e apagar membro: a foto entra na lista =====
  perform teste.ok(private.arquivos_do_membro(ana) >= 1, 'arquivos do membro contam o balde avatares');
  update public.perfil set exclusao_solicitada_em = now() where id = ana;
  perform teste.como(ana);
  perform teste.ok((select count(*) from public.listar_arquivos_membro(ana) where balde = 'avatares' and caminho = p_uso) = 1, 'a dona lista a própria foto para exclusão');
  perform teste.erro(format('select * from public.listar_arquivos_membro(%L)', bia), 'sem_permissao');  -- guarda preservada: IDOR
  perform teste.voltar();
  perform teste.como(bia);
  perform teste.erro(format('select * from public.listar_arquivos_membro(%L)', ana), 'sem_permissao');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
