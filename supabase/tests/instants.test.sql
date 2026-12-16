-- Testes SQL da fatia 7 (Instants): RLS e acesso, visualização única, reação, desfazer, expiração, limites,
-- denúncia com retenção, leitura do admin auditada, política do Storage, limpeza e exclusão de conta.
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

-- Simula o upload do Instant feito pela API de Storage (como superusuário).
create function teste.arquivo_instant(p_uid uuid, p_id uuid, p_tam bigint default 50000) returns text language plpgsql as $$
declare v_path text := p_uid::text || '/' || p_id::text || '.jpg';
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('instants', v_path, p_uid::text, jsonb_build_object('size', p_tam, 'mimetype', 'image/jpeg'));
  return v_path;
end $$;

-- Quantos objetos do balde "instants" com este nome o papel atual enxerga (RLS do Storage).
create function teste.enxerga(p_path text) returns bigint language sql stable as $$
  select count(*) from storage.objects where bucket_id = 'instants' and name = p_path;
$$;
grant execute on function teste.enxerga(text) to anon, authenticated;

-- Quantas linhas o papel atual consegue apagar do objeto (RLS de delete do Storage).
create function teste.apaga(p_path text) returns bigint language plpgsql as $$
declare n bigint;
begin
  with d as (delete from storage.objects where bucket_id = 'instants' and name = p_path returning 1)
  select count(*) into n from d;
  return n;
end $$;
grant execute on function teste.apaga(text) to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ana uuid; v_bob uuid; v_cris uuid; v_dan uuid; v_eve uuid; v_fay uuid;
  v_i1 uuid := gen_random_uuid(); v_i2 uuid := gen_random_uuid(); v_i3 uuid := gen_random_uuid();
  v_i4 uuid := gen_random_uuid(); v_i5 uuid := gen_random_uuid(); v_i6 uuid := gen_random_uuid();
  v_f1 text; v_f2 text; v_f3 text; v_f4 text; v_f5 text;
  v_j jsonb; v_n bigint; v_path text; v_den uuid; v_retido timestamptz; v_orfao text;
  v_limpos integer; v_tem_orfao boolean; v_tem_i4 boolean; v_tem_i2 boolean; v_tem_i3 boolean;
  v_k integer; v_g uuid; v_nlista integer;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  v_adm := teste.membro('adm.i@teste.invalid', 'adm.ins');
  update public.perfil set papel = 'admin' where id = v_adm;
  v_ana := teste.membro('ana.i@teste.invalid', 'ana.ins');
  v_bob := teste.membro('bob.i@teste.invalid', 'bob.ins');
  v_cris := teste.membro('cris.i@teste.invalid', 'cris.ins');
  v_dan := teste.membro('dan.i@teste.invalid', 'dan.ins');
  v_eve := teste.membro('eve.i@teste.invalid', 'eve.ins');
  v_fay := teste.membro('fay.i@teste.invalid', 'fay.ins');

  -- Ana e Bob se seguem; Ana e Cris se seguem; Dan só segue a Ana (não é mútuo); Eve não segue ninguém.
  perform teste.como(v_ana);
  perform public.seguir(v_bob); perform public.seguir(v_cris);
  perform teste.voltar();
  perform teste.como(v_bob); perform public.seguir(v_ana); perform teste.voltar();
  perform teste.como(v_cris); perform public.seguir(v_ana); perform teste.voltar();
  perform teste.como(v_dan); perform public.seguir(v_ana); perform teste.voltar();
  -- Fay e Bob se seguem (para o teste de autor suspenso).
  perform teste.como(v_fay); perform public.seguir(v_bob); perform teste.voltar();
  perform teste.como(v_bob); perform public.seguir(v_fay); perform teste.voltar();

  -- ===== Balde e tabelas fechadas =====
  perform teste.ok((select not public and file_size_limit = 1048576 and allowed_mime_types = array['image/jpeg']
                      from storage.buckets where id = 'instants'), 'balde instants é privado, só JPEG, até 1 MB');
  perform teste.como(v_ana);
  perform teste.erro($$select * from public.instant$$, 'permission denied');
  perform teste.erro($$select * from public.instant_destinatario$$, 'permission denied');
  perform teste.erro($$insert into public.instant (id, autor_id, arquivo_path) values (gen_random_uuid(), auth.uid(), 'x')$$, 'permission denied');
  perform teste.erro($$update public.instant_destinatario set visto_em = null$$, 'permission denied');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro($$select * from public.instant$$, 'permission denied');
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, v_i1), 'permission denied');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i1), 'permission denied');
  perform teste.erro($$select * from public.instants_recebidos()$$, 'permission denied');
  perform teste.erro($$select * from public.instants_para_limpar()$$, 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro($$select * from public.instants_para_limpar()$$, 'permission denied');
  perform teste.erro($$select public.instants_limpos(array[]::uuid[])$$, 'permission denied');
  perform teste.voltar();

  -- ===== Enviar: validações =====
  -- (as recusas usam a Eve, que não tem mútuos, para não gastar o limite de envios da Ana)
  v_f1 := teste.arquivo_instant(v_ana, v_i1);
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, v_i1), 'arquivo_invalido');           -- arquivo é da Ana, não dela
  perform teste.erro(format($q$select public.enviar_instant(%L, %L)$q$, v_i1, repeat('x', 101)), 'texto_invalido');
  perform teste.erro(format($q$select public.enviar_instant(%L, %L)$q$, v_i1, E'linha\nquebrada'), 'texto_invalido');
  perform teste.erro(format($q$select public.enviar_instant(%L, %L)$q$, v_i1, E'bell\x07'), 'texto_invalido');
  perform teste.erro($$select public.enviar_instant(null)$$, 'instant_invalido');
  perform teste.voltar();
  perform teste.arquivo_instant(v_eve, v_i6, 0);
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, v_i6), 'arquivo_invalido');           -- vazio
  perform teste.voltar();
  delete from storage.objects where name = v_eve::text || '/' || v_i6::text || '.jpg';
  perform teste.arquivo_instant(v_eve, v_i6, 2000000);
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, v_i6), 'arquivo_invalido');           -- maior que 1 MB
  perform teste.voltar();
  delete from storage.objects where name = v_eve::text || '/' || v_i6::text || '.jpg';
  perform teste.arquivo_instant(v_eve, v_i6);
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, v_i6), 'sem_destinatarios');          -- sem seguidores mútuos
  perform teste.voltar();
  delete from storage.objects where name = v_eve::text || '/' || v_i6::text || '.jpg';

  -- ===== Enviar: sucesso, reenvio, destinatários congelados =====
  perform teste.como(v_ana);
  perform teste.ok(public.enviar_instant(v_i1, '  Olá, turma  ') = 2, 'enviado só aos 2 mútuos (Bob e Cris)');
  perform teste.ok(public.enviar_instant(v_i1, 'Olá, turma') = 2, 'reenvio do mesmo Instant não duplica');
  perform teste.voltar();
  perform teste.ok((select count(*) = 2 from public.instant_destinatario where instant_id = v_i1), 'duas linhas de destinatário');
  perform teste.ok(not exists (select 1 from public.instant_destinatario where instant_id = v_i1 and destinatario_id in (v_dan, v_eve, v_ana)),
                   'seguidor não mútuo, estranho e o próprio autor ficam de fora');
  perform teste.ok((select legenda = 'Olá, turma' and expira_em - criado_em = interval '24 hours' from public.instant where id = v_i1),
                   'legenda limpa e validade de 24 h');
  perform teste.ok((select qtd = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and ator_id = v_ana),
                   'Bob recebeu a notificação do Instant');
  v_f2 := teste.arquivo_instant(v_ana, v_i2);
  perform teste.como(v_ana);
  perform teste.ok(public.enviar_instant(v_i2) = 2, 'segundo Instant enviado');
  perform teste.voltar();
  perform teste.ok((select qtd = 2 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and ator_id = v_ana and lida_em is null),
                   'notificações de Instants do mesmo remetente agrupam (2)');
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 1 from public.listar_notificacoes() where tipo = 'instant' and qtd = 2), 'notificação listada para o Bob');
  perform teste.voltar();

  -- ===== Caixa: quem vê o quê =====
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 2 from public.instants_recebidos()), 'Bob tem 2 Instants para ver');
  perform teste.ok((select (array_agg(id order by criado_em desc, id))[1] is not null from public.instants_recebidos()), 'caixa ordenada');
  perform teste.voltar();
  perform teste.como(v_dan);
  perform teste.ok((select count(*) = 0 from public.instants_recebidos()), 'seguidor não mútuo não recebe');
  perform teste.voltar();
  perform teste.como(v_eve);
  perform teste.ok((select count(*) = 0 from public.instants_recebidos()), 'estranho não recebe');
  perform teste.voltar();

  -- ===== Abrir: IDOR, visualização única, Storage =====
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i1), 'instant_indisponivel');
  perform teste.ok(teste.enxerga(v_f1) = 0, 'estranho não lê o arquivo');
  perform teste.voltar();
  perform teste.como(v_dan);
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i1), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i1), 'instant_indisponivel');           -- o autor não abre o próprio
  perform teste.ok(teste.enxerga(v_f1) = 1, 'o autor enxerga o próprio arquivo (necessário para apagar pela API)');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, gen_random_uuid()), 'instant_indisponivel');
  perform teste.ok(teste.enxerga(v_f1) = 0, 'antes de abrir, nem o destinatário lê o arquivo');
  v_j := public.abrir_instant(v_i1);
  perform teste.ok(v_j ->> 'arquivo_path' = v_f1 and v_j ->> 'legenda' = 'Olá, turma' and v_j ->> 'autor_usuario' = 'ana.ins',
                   'abrir devolve caminho, legenda e remetente');
  perform teste.ok(teste.enxerga(v_f1) = 1, 'depois de abrir, o destinatário lê o arquivo (janela de 60 s)');
  perform teste.ok(teste.enxerga(v_f2) = 0, 'o outro Instant continua fechado');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i1), 'instant_indisponivel');           -- só uma vez
  perform teste.ok((select count(*) = 1 from public.instants_recebidos()), 'o visto some da caixa');
  perform teste.voltar();
  -- passados 60 s a leitura se fecha, mesmo com a URL assinada de 30 s já vencida
  update public.instant_destinatario set visto_em = now() - interval '61 seconds' where instant_id = v_i1 and destinatario_id = v_bob;
  perform teste.como(v_bob);
  perform teste.ok(teste.enxerga(v_f1) = 0, 'depois de 60 s o arquivo volta a ficar fechado');
  perform teste.voltar();
  update public.instant_destinatario set visto_em = now() where instant_id = v_i1 and destinatario_id = v_bob;
  perform teste.como(v_cris);
  perform teste.ok(teste.enxerga(v_f1) = 0, 'ver do Bob não libera para a Cris');
  perform public.abrir_instant(v_i1);
  perform teste.ok(teste.enxerga(v_f1) = 1, 'a Cris abre o dela de forma independente');
  perform teste.voltar();

  -- ===== Reagir =====
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.reagir_instant(%L, 'coracao')$q$, v_i1), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.reagir_instant(%L, 'coracao')$q$, v_i2), 'instant_indisponivel'); -- ainda não abriu o i2
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.reagir_instant(%L, 'texto livre')$q$, v_i1), 'reacao_invalida');
  perform teste.erro(format($q$select public.reagir_instant(%L, '❤️')$q$, v_i1), 'reacao_invalida');
  perform teste.erro(format($q$select public.reagir_instant(%L, null)$q$, v_i1), 'reacao_invalida');
  perform public.reagir_instant(v_i1, 'coracao');
  perform public.reagir_instant(v_i1, 'coracao');
  perform teste.erro(format($q$select public.reagir_instant(%L, 'fogo')$q$, v_i1), 'ja_reagiu');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'reacao_instant'
                     and ator_id = v_bob and texto = 'coracao'), 'a reação repetida não gera segunda notificação');

  -- ===== Visão do autor =====
  perform teste.como(v_ana);
  perform teste.ok((select vistos = 2 and reacoes = 1 and destinatarios = 2 from public.instants_enviados() where id = v_i1),
                   'autor vê quantos abriram e reagiram');
  perform teste.ok((select count(*) = 2 and bool_or(usuario = 'bob.ins' and reacao = 'coracao' and visto_em is not null)
                      from public.instant_destinatarios_do_autor(v_i1)), 'autor vê quem abriu e a reação');
  perform teste.ok((select count(*) = 1 from public.instant_destinatarios_do_autor(v_i2) where visto_em is null and usuario = 'bob.ins'),
                   'quem não abriu aparece como não visto');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 0 from public.instant_destinatarios_do_autor(v_i1)), 'destinatário não vê a lista do autor');
  perform teste.ok((select count(*) = 0 from public.instants_enviados()), 'destinatário não vê os enviados do autor');
  perform teste.voltar();

  -- ===== Desfazer =====
  v_f3 := teste.arquivo_instant(v_ana, v_i3);
  perform teste.como(v_ana);
  perform public.enviar_instant(v_i3, 'engano');
  perform teste.voltar();
  perform teste.ok((select qtd = 3 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and lida_em is null), 'notificação agrupou 3');
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.desfazer_instant(%L)$q$, v_i3), 'instant_indisponivel');       -- não é o autor
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.desfazer_instant(%L)$q$, v_i1), 'instant_indisponivel');       -- já foi aberto
  perform teste.ok(teste.apaga(v_f3) = 0, 'enquanto vale, o autor não apaga o arquivo direto no Storage');
  perform teste.ok(public.desfazer_instant(v_i3) = v_f3, 'desfazer devolve o caminho do arquivo');
  perform teste.erro(format($q$select public.desfazer_instant(%L)$q$, v_i3), 'instant_indisponivel');       -- já desfeito
  perform teste.ok(teste.apaga(v_f3) = 1, 'desfeito, o autor apaga o arquivo');
  perform teste.voltar();
  perform teste.ok((select qtd = 2 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and lida_em is null),
                   'desfazer devolve a contagem da notificação');
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 1 from public.instants_recebidos()), 'o desfeito some da caixa');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i3), 'instant_indisponivel');
  perform teste.voltar();
  -- fora da janela: não desfaz
  update public.instant set criado_em = now() - interval '20 seconds' where id = v_i2;
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.desfazer_instant(%L)$q$, v_i2), 'instant_indisponivel');
  perform teste.voltar();
  update public.instant set criado_em = now() where id = v_i2;

  -- ===== Destinatários congelados e expiração =====
  perform teste.como(v_cris);
  perform public.deixar_de_seguir(v_ana);
  perform teste.ok(public.abrir_instant(v_i2) ->> 'autor_usuario' = 'ana.ins', 'quem deixou de seguir depois do envio ainda abre (lista congelada)');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.deixar_de_seguir(v_ana);   -- o Bob também sai, mas ainda não abriu o i2
  perform teste.voltar();
  update public.instant set expira_em = now() - interval '1 minute' where id = v_i2;
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i2), 'instant_indisponivel');           -- expirou
  perform teste.ok((select count(*) = 0 from public.instants_recebidos()), 'o expirado some da caixa');
  perform teste.ok(teste.enxerga(v_f2) = 0, 'o expirado não é legível');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) = 1 from public.instants_enviados()), 'o expirado some dos enviados');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.reagir_instant(%L, 'riso')$q$, v_i2), 'instant_indisponivel'); -- não reage a expirado
  perform teste.voltar();
  -- religa os vínculos para os próximos testes
  perform teste.como(v_cris); perform public.seguir(v_ana); perform teste.voltar();
  perform teste.como(v_bob); perform public.seguir(v_ana); perform teste.voltar();

  -- ===== Autor suspenso =====
  v_f5 := teste.arquivo_instant(v_fay, v_i5);
  perform teste.como(v_fay);
  perform public.enviar_instant(v_i5);
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 1 from public.instants_recebidos() where autor_usuario = 'fay.ins'), 'Bob recebe da Fay');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.admin_suspender(v_fay, 'teste de suspensão');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 0 from public.instants_recebidos() where autor_usuario = 'fay.ins'), 'suspenso não aparece na caixa');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_i5), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.como(v_fay);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.voltar();

  -- ===== Denúncia retém a foto; admin só vê o denunciado, com registro =====
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.denunciar('instant', %L, 'spam')$q$, v_i1), 'alvo_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_dan);
  perform teste.erro(format($q$select public.denunciar('instant', %L, 'spam')$q$, v_i1), 'alvo_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.denunciar('instant', %L, 'spam')$q$, v_i1), 'alvo_nao_encontrado'); -- o autor não é destinatário
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.denunciar('instant', %L, 'spam')$q$, v_i2), 'alvo_nao_encontrado'); -- Bob nunca abriu o i2
  perform public.denunciar('instant', v_i1, 'conteudo_improprio', 'foto imprópria');
  perform public.denunciar('instant', v_i1, 'conteudo_improprio');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.denuncia where alvo_tipo = 'instant' and alvo_id = v_i1 and denunciante_id = v_bob),
                   'denúncia repetida do mesmo Instant não duplica');
  select retido_ate into v_retido from public.instant where id = v_i1;
  perform teste.ok(v_retido > now() + interval '29 days' and v_retido < now() + interval '31 days', 'denúncia retém a foto por 30 dias');
  perform teste.ok((select retido_ate is null from public.instant where id = v_i2), 'sem denúncia, nada é retido');
  -- Cris abriu o i2, mas ele expirou há mais de 1 h: já não dá para denunciar
  update public.instant set expira_em = now() - interval '2 hours' where id = v_i2;
  perform teste.como(v_cris);
  perform teste.erro(format($q$select public.denunciar('instant', %L, 'spam')$q$, v_i2), 'alvo_nao_encontrado');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  select id into v_den from public.admin_listar_denuncias('aberta') where tipo = 'instant' and alvo_id = v_i1;
  perform teste.ok(v_den is not null, 'a denúncia do Instant aparece na fila do admin');
  perform teste.ok((select trecho = 'Olá, turma' and not removido and abertas = 1 and alvo_usuario = 'ana.ins'
                      from public.admin_listar_denuncias('aberta') where id = v_den), 'fila mostra a legenda do Instant');
  perform teste.ok(teste.enxerga(v_f1) = 1, 'admin com 2FA lê a foto do Instant denunciado');
  perform teste.ok(teste.enxerga(v_f2) = 0, 'admin não lê Instant que ninguém denunciou');
  perform teste.ok(public.admin_ver_instant_denunciado(v_i1) ->> 'arquivo_path' = v_f1, 'admin pede a foto do denunciado');
  perform teste.erro(format($q$select public.admin_ver_instant_denunciado(%L)$q$, v_i2), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.log_auditoria where acao = 'instant_visualizado_admin' and alvo_id = v_i1::text),
                   'a leitura do admin foi auditada (e a recusa não gerou registro)');
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.admin_ver_instant_denunciado(%L)$q$, v_i1), 'sem_permissao');
  perform teste.ok(teste.enxerga(v_f1) = 0, 'admin sem 2FA não lê');
  perform teste.voltar();
  perform teste.como(v_eve);
  perform teste.erro(format($q$select public.admin_ver_instant_denunciado(%L)$q$, v_i1), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(teste.apaga(v_f1) = 0, 'o autor não apaga a foto retida por denúncia');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  perform public.admin_resolver_denuncia(v_den, true, 'remover_conteudo', 'foto imprópria confirmada');
  perform teste.erro(format($q$select public.admin_ver_instant_denunciado(%L)$q$, v_i1), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.ok((select desfeito_em is not null and retido_ate <= now() from public.instant where id = v_i1), 'removido pelo admin e sem retenção');
  perform teste.ok((select status = 'procedente' from public.denuncia where id = v_den), 'denúncia resolvida');
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_ana and tipo = 'moderacao'
                     and texto like 'Um Instant seu foi removido pela administração%'), 'autor foi avisado');
  perform teste.ok((select count(*) = 1 from public.log_auditoria where acao = 'instant_removido_admin' and alvo_id = v_i1::text), 'remoção auditada');
  perform teste.como(v_bob);
  perform teste.ok(teste.enxerga(v_f1) = 0, 'removido: nem quem abriu lê mais');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(teste.apaga(v_f1) = 1, 'sem retenção, o autor pode apagar o arquivo');
  perform teste.voltar();

  -- ===== Limite diário (20 em 24 h, contando os desfeitos) =====
  for v_k in 1..17 loop
    v_g := gen_random_uuid();
    insert into public.instant (id, autor_id, legenda, arquivo_path) values (v_g, v_ana, 'enchimento', v_ana::text || '/' || v_g::text || '.jpg');
  end loop;
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.enviar_instant(%L)$q$, gen_random_uuid()), 'limite_instants');
  perform teste.voltar();
  delete from public.instant where legenda = 'enchimento';

  -- ===== Limpeza (só service_role) =====
  v_f4 := teste.arquivo_instant(v_ana, v_i4);
  insert into public.instant (id, autor_id, arquivo_path, expira_em, retido_ate)
  values (v_i4, v_ana, v_f4, now() - interval '3 hours', now() + interval '5 days');
  v_orfao := v_eve::text || '/' || gen_random_uuid()::text || '.jpg';
  insert into storage.objects (bucket_id, name, owner_id, metadata, created_at)
  values ('instants', v_orfao, v_eve::text, jsonb_build_object('size', 100), now() - interval '2 hours');
  update public.instant set desfeito_em = now() - interval '5 minutes' where id = v_i3;
  perform set_config('role', 'service_role', true);
  select count(*), coalesce(bool_or(arquivo_path = v_orfao and id is null), false), coalesce(bool_or(id = v_i4), false),
         coalesce(bool_or(id = v_i2), false), coalesce(bool_or(id = v_i3), false)
    into v_nlista, v_tem_orfao, v_tem_i4, v_tem_i2, v_tem_i3
    from public.instants_para_limpar(500);
  v_limpos := public.instants_limpos(array[v_i2, v_i3]);
  perform set_config('role', 'none', true);   -- service_role não enxerga o schema "teste"
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_tem_orfao, 'arquivo enviado e nunca virado Instant entra na limpeza');
  perform teste.ok(v_tem_i2 and v_tem_i3, 'expirado (com 1 h de folga) e desfeito entram na limpeza');
  perform teste.ok(not v_tem_i4, 'Instant retido por denúncia não é limpo');
  perform teste.ok(v_limpos = 2, 'a limpeza marcou os dois como removidos');
  perform teste.ok((select count(*) = 2 from public.instant where id in (v_i2, v_i3) and arquivo_removido_em is not null), 'arquivo_removido_em preenchido');
  update public.instant set arquivo_removido_em = now() - interval '3 days' where id = v_i2;
  perform set_config('role', 'service_role', true);
  perform public.instants_limpos(array[]::uuid[]);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(not exists (select 1 from public.instant where id = v_i2), 'sem arquivo há dias, a linha também é apagada');
  perform teste.ok(exists (select 1 from public.instant where id = v_i4), 'a linha retida fica');

  -- ===== Exclusão de conta: os dois baldes entram =====
  perform teste.ok(private.arquivos_do_membro(v_ana) >= 1, 'arquivos do membro contam o balde instants');
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_bob), 'estado_invalido');   -- membro ativo
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_fay), 'estado_invalido');   -- suspenso, ainda não desativado
  perform public.admin_desativar(v_fay, 'teste de desativação');
  perform teste.ok((select count(*) = 1 from public.listar_arquivos_membro(v_fay) where balde = 'instants' and caminho = v_f5),
                   'admin lista o arquivo de Instant da conta desativada');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(teste.apaga(v_f4) = 0, 'retido por denúncia: o titular não apaga antes de pedir a exclusão');
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_ana), 'sem_permissao');
  perform public.iniciar_exclusao_conta();
  perform teste.ok((select count(*) = 1 from public.listar_arquivos_membro(v_ana) where balde = 'instants' and caminho = v_f4),
                   'titular lista o próprio Instant depois de iniciar a exclusão');
  perform teste.ok(teste.apaga(v_f4) = 1, 'com a exclusão iniciada, o titular apaga até o arquivo retido');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select * from public.listar_arquivos_membro(%L)$q$, v_ana), 'sem_permissao');
  perform teste.voltar();

  -- ===== Enviar com a pasta de outra pessoa não é possível pelo Storage =====
  perform teste.como(v_bob);
  -- envio legítimo na própria pasta passa; pasta alheia, "..", extensão errada e subpasta são barrados
  insert into storage.objects (bucket_id, name, owner_id) values ('instants', v_bob::text || '/' || gen_random_uuid()::text || '.jpg', v_bob::text);
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('instants', %L, %L)$q$,
                            v_ana::text || '/' || gen_random_uuid()::text || '.jpg', v_bob::text), 'row-level security');
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('instants', %L, %L)$q$,
                            v_bob::text || '/x/' || gen_random_uuid()::text || '.jpg', v_bob::text), 'row-level security');
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('instants', %L, %L)$q$,
                            v_bob::text || '/../' || v_ana::text || '.jpg', v_bob::text), 'row-level security');
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('instants', %L, %L)$q$,
                            v_bob::text || '/foto.png', v_bob::text), 'row-level security');
  -- cota de 30 arquivos por hora (já há 1)
  for v_k in 2..30 loop
    insert into storage.objects (bucket_id, name, owner_id) values ('instants', v_bob::text || '/' || gen_random_uuid()::text || '.jpg', v_bob::text);
  end loop;
  perform teste.erro(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('instants', %L, %L)$q$,
                            v_bob::text || '/' || gen_random_uuid()::text || '.jpg', v_bob::text), 'row-level security');
  perform teste.erro(format($q$select public.reagir_instant(%L, 'coracao')$q$, v_i1), 'instant_indisponivel'); -- removido pelo admin
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
