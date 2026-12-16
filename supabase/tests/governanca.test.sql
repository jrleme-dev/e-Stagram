-- Testes SQL da fatia 5 (denúncias, moderação, suspensão/desativação/anonimização/exclusão, auditoria, Storage).
-- Rode em transação revertida: cole o arquivo inteiro no SQL Editor ou via MCP; termina com rollback e imprime TESTES_OK.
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
  v_adm uuid; v_ana uuid; v_bob uuid; v_cris uuid; v_dan uuid; v_eve uuid; v_fay uuid;
  v_p1 uuid := gen_random_uuid(); v_p2 uuid := gen_random_uuid(); v_p3 uuid := gen_random_uuid();
  v_p4 uuid := gen_random_uuid(); v_p5 uuid := gen_random_uuid();
  v_c1 uuid := gen_random_uuid();
  v_d_p1 uuid; v_d_c1 uuid; v_d_ana uuid; v_d_bob uuid;
  v_n bigint; v_i integer; v_path text;
begin
  -- simula a API do Storage (o banco bloqueia DELETE direto em storage.objects); o RLS continua valendo
  perform set_config('storage.allow_delete_query', 'true', true);
  v_adm := teste.membro('adm.g@teste.invalid', 'adm.gov');
  update public.perfil set papel = 'admin' where id = v_adm;
  v_ana := teste.membro('ana.g@teste.invalid', 'ana.gov');
  v_bob := teste.membro('bob.g@teste.invalid', 'bob.gov');
  v_cris := teste.membro('cris.g@teste.invalid', 'cris.gov');
  v_dan := teste.membro('dan.g@teste.invalid', 'dan.gov');
  v_eve := teste.membro('eve.g@teste.invalid', 'eve.gov');
  v_fay := teste.membro('fay.g@teste.invalid', 'fay.gov');

  perform teste.como(v_ana);
  perform public.publicar_post(v_p1, 'Post da Ana');
  perform public.publicar_post(v_p3, 'Terceiro post da Ana');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.publicar_post(v_p2, 'Post do Bob');
  perform public.comentar(v_c1, v_p1, 'Comentário do Bob');
  perform teste.voltar();

  -- ===== Denunciar =====
  perform teste.como(v_bob);
  perform public.denunciar('post', v_p1, 'spam', '  lixo  ');
  perform public.denunciar('post', v_p1, 'spam');
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam')$q$, v_p2), 'denuncia_propria');
  perform teste.erro(format($q$select public.denunciar('perfil', %L, 'spam')$q$, v_bob), 'denuncia_propria');
  perform teste.erro($$select public.denunciar('post', gen_random_uuid(), 'spam')$$, 'alvo_nao_encontrado');
  perform teste.erro(format($q$select public.denunciar('comentario', %L, 'spam')$q$, v_p1), 'alvo_nao_encontrado');
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam', E'oi\x07')$q$, v_p1), 'texto_invalido');
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam', repeat('x', 301))$q$, v_p1), 'texto_invalido');
  perform teste.erro($$select public.denunciar('post', null, 'spam')$$, 'denuncia_invalida');
  perform teste.erro($$select public.denunciar('post', gen_random_uuid(), 'motivo_que_nao_existe')$$, 'invalid input value for enum');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.denuncia where denunciante_id = v_bob and alvo_id = v_p1), 'denúncia repetida não duplica');
  perform teste.ok((select detalhe = 'lixo' and alvo_perfil_id = v_ana and status = 'aberta' from public.denuncia where denunciante_id = v_bob and alvo_id = v_p1), 'detalhe normalizado e dono do conteúdo registrado');

  perform teste.como(v_cris);
  perform public.denunciar('post', v_p1, 'assedio');
  perform public.denunciar('comentario', v_c1, 'spam');
  perform public.denunciar('perfil', v_ana, 'outro', 'perfil suspeito');
  perform teste.voltar();
  perform teste.ok((select count(*) = 4 from public.denuncia where status = 'aberta'), '4 denúncias abertas');

  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam')$q$, v_p1), 'permission denied');
  perform teste.erro($$select * from public.denuncia$$, 'permission denied');
  perform teste.erro($$select * from public.admin_listar_denuncias()$$, 'permission denied');
  perform teste.voltar();

  -- membro comum: não lê denúncia nem chama função de admin
  perform teste.como(v_bob);
  perform teste.ok(teste.contar($$select * from public.denuncia$$) = 0, 'membro não lê denúncias (nem as próprias)');
  perform teste.erro($$insert into public.denuncia (alvo_tipo, alvo_id, alvo_perfil_id, motivo) values ('post', gen_random_uuid(), auth.uid(), 'spam')$$, 'permission denied');
  perform teste.erro($$select * from public.admin_listar_denuncias()$$, 'sem_permissao');
  perform teste.erro($$select * from public.admin_listar_membros()$$, 'sem_permissao');
  perform teste.erro(format($q$select public.admin_suspender(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_desativar(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_reativar(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_anonimizar(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_apagar_membro(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_remover_post(%L, 'motivo válido')$q$, v_p1), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_remover_comentario(%L, 'motivo válido')$q$, v_c1), 'sem_permissao');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'nenhuma', 'motivo válido')$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_ana), 'sem_permissao');
  perform teste.voltar();

  -- admin sem 2FA concluída (aal1) não vale
  perform teste.como(v_adm, 'aal1');
  perform teste.ok(teste.contar($$select * from public.denuncia$$) = 0, 'admin em aal1 não lê denúncias');
  perform teste.erro($$select * from public.admin_listar_denuncias()$$, 'sem_permissao');
  perform teste.erro(format($q$select public.admin_suspender(%L, 'motivo válido')$q$, v_ana), 'sem_permissao');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  perform teste.ok(teste.contar($$select * from public.denuncia$$) = 4, 'admin em aal2 lê as denúncias');
  perform teste.ok(teste.contar($$select * from public.admin_listar_denuncias()$$) = 4, 'fila lista 4');
  perform teste.ok((select abertas = 2 and trecho = 'Post da Ana' and tipo = 'post' and not removido
                      from public.admin_listar_denuncias() where alvo_id = v_p1 and denunciante = 'bob.gov'), 'fila traz trecho e total de abertas no alvo');
  perform teste.ok((select tipo = 'comentario' and post_id = v_p1 and trecho = 'Comentário do Bob'
                      from public.admin_listar_denuncias() where alvo_id = v_c1), 'denúncia de comentário aponta o post');
  perform teste.ok(teste.contar($$select * from public.admin_listar_denuncias('procedente')$$) = 0, 'filtro por status');
  perform teste.ok(teste.contar($$select * from public.admin_listar_denuncias('aberta', null, null, 2)$$) = 2, 'limite de página');
  perform teste.voltar();

  -- limite de 10 denúncias por hora
  perform teste.como(v_dan);
  for v_i in 1..10 loop
    perform public.denunciar('post', v_p2, 'spam');
  end loop;
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam')$q$, v_p2), 'limite_denuncias');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.denuncia where denunciante_id = v_dan), 'rajada não gera denúncias duplicadas');

  select id into v_d_p1 from public.denuncia where denunciante_id = v_bob and alvo_id = v_p1;
  select id into v_d_c1 from public.denuncia where alvo_id = v_c1;
  select id into v_d_ana from public.denuncia where denunciante_id = v_cris and alvo_tipo = 'perfil';

  -- ===== Resolver =====
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, false, 'remover_conteudo', 'motivo válido')$q$, v_d_p1), 'acao_invalida');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'inventada', 'motivo válido')$q$, v_d_p1), 'acao_invalida');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, null, 'nenhuma', 'motivo válido')$q$, v_d_p1), 'acao_invalida');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'remover_conteudo', 'motivo válido')$q$, v_d_ana), 'acao_invalida');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'nenhuma', 'x')$q$, v_d_p1), 'motivo_invalido');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'nenhuma', null)$q$, v_d_p1), 'motivo_invalido');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'nenhuma', repeat('m', 301))$q$, v_d_p1), 'motivo_invalido');
  perform teste.erro($$select public.admin_resolver_denuncia(gen_random_uuid(), true, 'nenhuma', 'motivo válido')$$, 'denuncia_nao_encontrada');
  perform teste.ok((select status = 'aberta' from public.denuncia where id = v_d_p1), 'erros não resolvem nada');

  perform public.admin_resolver_denuncia(v_d_p1, true, 'remover_conteudo', 'Spam comprovado');
  perform teste.erro(format($q$select public.admin_resolver_denuncia(%L, true, 'nenhuma', 'motivo válido')$q$, v_d_p1), 'denuncia_nao_encontrada');
  perform teste.voltar();
  perform teste.ok((select removido_em is not null and removido_por = v_adm from public.post where id = v_p1), 'post removido pelo admin');
  perform teste.ok((select count(*) = 2 and bool_and(resolucao = 'Spam comprovado' and resolvida_por = v_adm)
                      from public.denuncia where alvo_id = v_p1 and status = 'procedente'), 'todas as denúncias abertas do mesmo alvo foram resolvidas');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'moderacao' and texto like '%Spam comprovado%'), 'autora é avisada');
  perform teste.como(v_ana);
  perform teste.ok(exists (select 1 from public.listar_notificacoes(null, null, 20) where tipo = 'moderacao' and texto like '%Spam comprovado%'), 'aviso aparece na lista da autora');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.log_auditoria where acao = 'post_removido_admin' and ator = v_adm and alvo_id = v_p1::text and motivo = 'Spam comprovado'), 'auditoria da remoção');
  perform teste.ok((select (detalhes ->> 'denuncias')::int = 2 and detalhes ->> 'acao' = 'remover_conteudo' from public.log_auditoria where acao = 'denuncia_resolvida' and alvo_id = v_d_p1::text), 'auditoria da resolução');

  perform teste.como(v_adm, 'aal2');
  perform public.admin_resolver_denuncia(v_d_c1, true, 'remover_conteudo', 'Ofensivo');
  perform public.admin_resolver_denuncia(v_d_ana, false, 'nenhuma', 'Sem indício');
  perform teste.voltar();
  perform teste.ok((select removido_em is not null from public.comentario where id = v_c1), 'comentário removido');
  perform teste.ok((select status = 'ativo' from public.perfil where id = v_ana), 'denúncia improcedente não pune');
  perform teste.ok((select status = 'improcedente' from public.denuncia where id = v_d_ana), 'improcedente registrada');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'comentario_removido_admin' and ator = v_adm), 'auditoria do comentário');

  -- remoção direta pelo admin
  perform teste.como(v_adm, 'aal2');
  perform public.admin_remover_post(v_p3, 'Conteúdo impróprio');
  perform teste.erro(format($q$select public.admin_remover_post(%L, 'Conteúdo impróprio')$q$, v_p3), 'post_nao_encontrado');
  perform teste.erro(format($q$select public.admin_remover_post(%L, 'xx')$q$, v_p2), 'motivo_invalido');
  perform teste.erro($$select public.admin_remover_comentario(gen_random_uuid(), 'Conteúdo impróprio')$$, 'comentario_nao_encontrado');
  perform teste.voltar();

  -- ===== Suspender (por denúncia) =====
  perform teste.como(v_cris);
  perform public.denunciar('perfil', v_bob, 'assedio');
  perform teste.voltar();
  select id into v_d_bob from public.denuncia where alvo_tipo = 'perfil' and alvo_id = v_bob and status = 'aberta';
  insert into auth.sessions (id, user_id) values (gen_random_uuid(), v_bob);
  perform teste.ok((select count(*) = 1 from auth.sessions where user_id = v_bob), 'sessão de teste criada');
  perform teste.como(v_adm, 'aal2');
  perform public.admin_resolver_denuncia(v_d_bob, true, 'suspender_autor', 'Assédio reiterado');
  perform teste.voltar();
  perform teste.ok((select status = 'suspenso' from public.perfil where id = v_bob), 'autor suspenso');
  perform teste.ok(not exists (select 1 from auth.sessions where user_id = v_bob), 'sessões revogadas');
  perform teste.ok((select banned_until > now() + interval '50 years' from auth.users where id = v_bob), 'login bloqueado');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'membro_suspenso' and alvo_id = v_bob::text and motivo = 'Assédio reiterado'), 'auditoria da suspensão');
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.curtir(%L)$q$, v_p3), 'sem_permissao');
  perform teste.erro(format($q$select public.denunciar('post', %L, 'spam')$q$, v_p3), 'sem_permissao');
  perform teste.erro($$select public.iniciar_exclusao_conta()$$, 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok(teste.contar(format($q$select * from public.post where id = %L$q$, v_p2)) = 0, 'post de suspenso some para os outros');
  perform teste.voltar();

  -- ===== Reativar e guardas =====
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.admin_reativar(%L, 'x')$q$, v_bob), 'motivo_invalido');
  perform teste.erro(format($q$select public.admin_suspender(%L, 'motivo válido')$q$, v_bob), 'estado_invalido');
  perform public.admin_reativar(v_bob, 'Revisado e liberado');
  perform teste.erro(format($q$select public.admin_reativar(%L, 'motivo válido')$q$, v_bob), 'estado_invalido');
  perform teste.erro(format($q$select public.admin_suspender(%L, 'motivo válido')$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.admin_desativar(%L, 'motivo válido')$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.admin_apagar_membro(%L, 'motivo válido')$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro($$select public.admin_suspender(gen_random_uuid(), 'motivo válido')$$, 'perfil_nao_encontrado');
  perform teste.voltar();
  perform teste.ok((select status = 'ativo' from public.perfil where id = v_bob), 'membro reativado');
  perform teste.ok((select banned_until is null from auth.users where id = v_bob), 'login liberado');
  perform teste.ok((select detalhes ->> 'estado_anterior' = 'suspenso' from public.log_auditoria where acao = 'membro_reativado' and alvo_id = v_bob::text), 'auditoria da reativação');
  perform teste.como(v_cris);
  perform teste.ok(teste.contar(format($q$select * from public.post where id = %L$q$, v_p2)) = 1, 'conteúdo volta com a reativação');
  perform teste.voltar();

  -- ===== Desativar, anonimizar, apagar (com arquivos no Storage) =====
  v_path := teste.arquivo(v_eve, v_p4, 0);
  perform teste.como(v_eve);
  perform public.publicar_post(v_p4, 'Post da Eve', jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 100, 'altura', 100)));
  perform public.seguir(v_ana);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.seguir(v_eve);
  perform teste.voltar();
  insert into public.notificacao (destinatario_id, tipo, texto) values (v_eve, 'moderacao', 'aviso qualquer');

  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.admin_anonimizar(%L, 'motivo válido')$q$, v_eve), 'estado_invalido');
  perform teste.erro(format($q$select public.admin_apagar_membro(%L, 'motivo válido')$q$, v_eve), 'estado_invalido');
  perform public.admin_desativar(v_eve, 'Saiu do grupo');
  perform teste.erro(format($q$select public.admin_desativar(%L, 'motivo válido')$q$, v_eve), 'estado_invalido');
  perform teste.voltar();
  perform teste.ok((select status = 'desativado' from public.perfil where id = v_eve), 'membro desativado');
  perform teste.ok((select banned_until is not null from auth.users where id = v_eve), 'desativado não loga');
  perform teste.como(v_ana);
  perform teste.ok(teste.contar(format($q$select * from public.post where id = %L$q$, v_p4)) = 0, 'conteúdo do desativado fica oculto');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  perform public.admin_anonimizar(v_eve, 'Pedido do titular');
  perform teste.erro(format($q$select public.admin_anonimizar(%L, 'motivo válido')$q$, v_eve), 'estado_invalido');
  perform teste.erro(format($q$select public.admin_reativar(%L, 'motivo válido')$q$, v_eve), 'membro_anonimizado');
  perform teste.voltar();
  perform teste.ok((select nome = 'Ex-membro' and usuario like 'ex.%' and bio = '' and cargo is null and anonimizado_em is not null and status = 'desativado'
                      from public.perfil where id = v_eve), 'perfil anonimizado');
  perform teste.ok((select email like 'anonimo-%@anonimizado.invalid' and raw_user_meta_data = '{}'::jsonb from auth.users where id = v_eve), 'e-mail e metadados do login anonimizados');
  perform teste.ok((select email::text like 'anonimo-%@anonimizado.invalid' from public.convite where usado_por = v_eve), 'e-mail do convite anonimizado');
  perform teste.ok(not exists (select 1 from public.seguidor where seguidor_id = v_eve or seguido_id = v_eve), 'seguidores removidos');
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_eve), 'notificações removidas');
  perform teste.ok(not exists (select 1 from public.log_auditoria where ator = v_adm and (detalhes::text like '%@%' or coalesce(motivo, '') like '%@%')), 'auditoria sem e-mail');

  -- apagar exige o Storage limpo
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.admin_apagar_membro(%L, 'motivo válido')$q$, v_eve), 'arquivos_pendentes');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_ana), 'estado_invalido');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_adm), 'estado_invalido');
  perform teste.ok((select count(*) = 1 from public.listar_arquivos_membro(v_eve)), 'admin lista os arquivos do membro desativado');
  perform teste.ok(teste.contar(format($q$select * from storage.objects where bucket_id = 'posts' and name like %L$q$, v_eve::text || '/%')) = 1, 'admin enxerga o arquivo no Storage');
  with apagados as (delete from storage.objects where bucket_id = 'posts' and name like v_eve::text || '/%' returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 1, 'admin apaga arquivo de outro membro pela API do Storage');
  perform public.admin_apagar_membro(v_eve, 'Prazo de retenção encerrado');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.perfil where id = v_eve) and not exists (select 1 from auth.users where id = v_eve), 'membro apagado');
  perform teste.ok(not exists (select 1 from public.post where id = v_p4), 'posts do membro apagados em cascata');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'membro_apagado' and alvo_id = v_eve::text), 'auditoria da exclusão sobrevive ao membro');

  -- membro comum não mexe no Storage de outros (nem o admin em aal1)
  v_path := teste.arquivo(v_ana, v_p5, 0);
  perform teste.como(v_cris);
  with apagados as (delete from storage.objects where bucket_id = 'posts' returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 0, 'membro não apaga arquivo alheio');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  with apagados as (delete from storage.objects where bucket_id = 'posts' returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 0, 'admin sem 2FA não apaga arquivos');
  perform teste.voltar();
  delete from storage.objects where bucket_id = 'posts' and name = v_path;

  -- ===== Exclusão total pelo titular =====
  v_path := teste.arquivo(v_cris, v_p5, 0);
  perform teste.como(v_cris);
  perform public.publicar_post(v_p5, 'Post da Cris', jsonb_build_array(jsonb_build_object('path', v_path, 'largura', 100, 'altura', 100)));
  perform teste.erro($$select public.apagar_minha_conta()$$, 'exclusao_nao_iniciada');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_cris), 'sem_permissao');
  with apagados as (delete from storage.objects where bucket_id = 'posts' and name = v_path returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 0, 'antes de pedir a exclusão, imagem publicada não pode ser apagada pela API');
  perform public.iniciar_exclusao_conta();
  perform teste.erro($$select public.apagar_minha_conta()$$, 'arquivos_pendentes');
  perform teste.ok((select count(*) = 1 from public.listar_arquivos_membro(v_cris)), 'titular lista os próprios arquivos');
  with apagados as (delete from storage.objects where bucket_id = 'posts' and name = v_path returning 1) select count(*) into v_n from apagados;
  perform teste.ok(v_n = 1, 'após pedir a exclusão, o titular apaga os próprios arquivos');
  perform public.apagar_minha_conta();
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.perfil where id = v_cris) and not exists (select 1 from auth.users where id = v_cris), 'conta excluída');
  perform teste.ok(not exists (select 1 from public.post where autor_id = v_cris) and not exists (select 1 from public.comentario where autor_id = v_cris), 'conteúdo excluído');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'conta_excluida_pelo_titular' and alvo_id = v_cris::text and ator is null), 'auditoria sem dados pessoais');
  perform teste.ok(exists (select 1 from public.denuncia where denunciante_id is null), 'denúncias feitas por quem saiu permanecem, sem vínculo');

  -- admin não se exclui por aqui
  perform teste.como(v_adm, 'aal2');
  perform teste.erro($$select public.iniciar_exclusao_conta()$$, 'acao_nao_permitida');
  perform teste.voltar();

  -- 2FA do titular
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), v_fay, 'teste', 'totp', 'verified', now(), now());
  perform teste.como(v_fay, 'aal1');
  perform teste.erro($$select public.iniciar_exclusao_conta()$$, 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_fay, 'aal2');
  perform public.iniciar_exclusao_conta();
  perform teste.voltar();

  -- ===== Membros (admin vê e-mail; ninguém mais) =====
  perform teste.como(v_adm, 'aal2');
  perform teste.ok((select email = 'ana.g@teste.invalid' and status = 'ativo' and papel = 'membro' from public.admin_listar_membros('ana.g')), 'admin vê o e-mail');
  perform teste.ok(teste.contar($$select * from public.admin_listar_membros('ana.g@')$$) = 1, 'busca por e-mail');
  perform teste.ok(teste.contar($$select * from public.admin_listar_membros('%')$$) = 0, 'curinga escapado');
  perform teste.ok((select denuncias_abertas = 0 from public.admin_listar_membros('ana.g')), 'contagem de denúncias abertas');
  perform teste.ok(teste.contar($$select * from public.admin_listar_membros(null, null, null, 2)$$) = 2, 'limite de página');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro($$select * from public.admin_listar_membros()$$, 'sem_permissao');
  perform teste.voltar();

  -- ===== Auditoria: lida só pelo admin, imutável, uma linha por ação =====
  perform teste.como(v_ana);
  perform teste.ok(teste.contar($$select * from public.log_auditoria$$) = 0, 'membro não lê auditoria');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform teste.ok(teste.contar($$select * from public.log_auditoria where acao like 'membro_%' or acao like '%_admin' or acao like 'denuncia_%'$$) >= 9, 'admin lê a auditoria');
  perform teste.erro($$update public.log_auditoria set motivo = 'adulterado'$$, 'permission denied');
  perform teste.erro($$delete from public.log_auditoria$$, 'permission denied');
  perform teste.voltar();
  perform teste.erro($$delete from public.log_auditoria where ator is not null$$, 'log_imutavel');
  perform teste.erro($$update public.log_auditoria set motivo = 'adulterado'$$, 'log_imutavel');
  perform teste.ok((select count(distinct acao) = 9 from public.log_auditoria
                     where acao in ('post_removido_admin', 'comentario_removido_admin', 'denuncia_resolvida', 'membro_suspenso',
                                    'membro_reativado', 'membro_desativado', 'membro_anonimizado', 'membro_apagado', 'conta_excluida_pelo_titular')),
                   'cada ação administrativa gerou registro');
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
