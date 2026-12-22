-- Testes SQL da Agenda Diária (ticket 49a). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim (o erro final desfaz tudo) e depois confira que não sobrou schema teste, usuário nem
-- convite de teste. Não supõe tabelas vazias: as asserções usam só os ids criados aqui.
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

-- Primeira data livre (sem Diária publicada) dentro da janela, para não esbarrar em edição real.
create function teste.data_livre(p_a integer default 0) returns date language sql as $$
  select d::date from generate_series(private.agenda_hoje() - 28, private.agenda_hoje(), interval '1 day') d
   where not exists (select 1 from public.agenda_edicao e where e.tipo = 'diaria' and e.estado = 'publicada' and e.data = d::date)
   order by d desc offset p_a limit 1;
$$;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cris uuid; v_ed uuid; v_adm uuid; v_sus uuid; v_ext uuid;
  v_hoje date := private.agenda_hoje();
  v_dia date := teste.data_livre(0);
  v_dia2 date := teste.data_livre(1);
  v_d1 uuid; v_d2 uuid; v_d3 uuid; v_esp uuid; v_rasc uuid; v_pub jsonb;
  v_dados jsonb; v_j jsonb; v_r jsonb; v_n integer; v_a integer; v_b integer;
  v_link_ok text := 'https://nucleo.grupocriar.com.br/central_noticias/visualizar_clippings/visualizar/123';
begin
  v_ana := teste.membro('ana.ag@teste.invalid', 'ana.ag');      -- membro comum
  v_bob := teste.membro('bob.ag@teste.invalid', 'bob.ag');      -- vai ser editor
  v_cris := teste.membro('cris.ag@teste.invalid', 'cris.ag');   -- membro comum
  v_adm := teste.membro('adm.ag@teste.invalid', 'adm.ag');      -- admin
  v_sus := teste.membro('sus.ag@teste.invalid', 'sus.ag');      -- suspenso
  v_ext := teste.membro('ext.ag@teste.invalid', 'ext.ag');      -- será anonimizado
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.ok(v_dia is not null and v_dia2 is not null and v_dia <> v_dia2, 'datas livres para o teste');

  v_dados := jsonb_build_object(
    'titulo', 'Agenda Diária',
    'blocos', jsonb_build_array(
      jsonb_build_object('secao', 'hoje', 'tipo', 'paragrafo', 'conteudo', jsonb_build_object('texto', 'Hoje houve 142 atendimentos.')),
      jsonb_build_object('secao', 'hoje', 'tipo', 'indicadores', 'conteudo', jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('rotulo', 'Atendimentos', 'valor', '142'))))),
    'itens', jsonb_build_array(
      jsonb_build_object('secao', 'clipping', 'titulo', 'Título A', 'fonte', 'Portal G1', 'resumo', 'Resumo A', 'link', v_link_ok, 'destaque', true),
      jsonb_build_object('secao', 'clipping', 'titulo', 'Título B', 'fonte', 'Outro', 'resumo', 'Resumo B', 'link', 'https://evil.example.com/x'),
      jsonb_build_object('secao', 'saude', 'titulo', 'Dica de saúde', 'resumo', 'Beba água.')),
    'quiz', jsonb_build_object('pergunta', 'Qual é a certa?', 'alternativas', jsonb_build_array('Um', 'Dois', 'Três', 'Quatro'), 'correta', 1, 'explicacao', 'É a segunda.'));

  -- ===== Anônimo: nada executa =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.agenda_listar()', 'permission denied');
  perform teste.erro('select * from public.agenda_hoje()', 'permission denied');
  perform teste.erro(format($q$select public.agenda_obter(%L)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 0)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro('select public.agenda_sou_editor()', 'permission denied');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_hoje), 'permission denied');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, v_ana), 'permission denied');
  perform teste.erro('select * from public.agenda_edicao', 'permission denied');
  perform teste.voltar();

  -- ===== Membro comum: tabelas fechadas e sem acesso de editor =====
  perform teste.como(v_ana);
  perform teste.erro('select * from public.agenda_edicao', 'permission denied');
  perform teste.erro('select * from public.agenda_item', 'permission denied');
  perform teste.erro('select * from public.agenda_bloco', 'permission denied');
  perform teste.erro('select * from public.agenda_quiz', 'permission denied');
  perform teste.erro('select * from public.agenda_quiz_gabarito', 'permission denied');
  perform teste.erro('select * from public.agenda_quiz_resposta', 'permission denied');
  perform teste.erro('select * from public.agenda_placar', 'permission denied');
  perform teste.erro('select * from public.agenda_editor', 'permission denied');
  perform teste.erro(format($q$insert into public.agenda_placar (perfil_id, respondidas, acertos) values (%L, 99, 99)$q$, v_ana), 'permission denied');
  perform teste.erro('select private.agenda_pode_editar()', 'permission denied');
  perform teste.erro('select private.agenda_montar(gen_random_uuid(), gen_random_uuid(), true)', 'permission denied');
  perform teste.ok(public.agenda_sou_editor() = false, 'membro comum não é editor');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_hoje), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, '{}'::jsonb)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_publicar(%L, true)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_excluir(%L)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro('select * from public.agenda_editor_listar()', 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_editor_obter(%L)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, v_ana), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_revogar_editor(%L)$q$, v_bob), 'sem_permissao');
  perform teste.erro('select * from public.agenda_listar_editores()', 'sem_permissao');
  perform teste.voltar();

  -- ===== Suspenso: nada =====
  perform teste.como(v_sus);
  perform teste.erro('select * from public.agenda_listar()', 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_obter(%L)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro('select * from public.agenda_meu_placar()', 'sem_permissao');
  perform teste.voltar();

  -- ===== Admin sem 2FA (aal1) não concede nem edita; com 2FA concede =====
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, v_bob), 'sem_permissao');
  perform teste.ok(public.agenda_sou_editor() = false, 'admin sem aal2 não edita');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  perform teste.ok(public.agenda_sou_editor() = true, 'admin com aal2 edita');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, v_sus), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.agenda_conceder_editor(%L)$q$, gen_random_uuid()), 'acao_nao_permitida');
  perform public.agenda_conceder_editor(v_bob);
  perform public.agenda_conceder_editor(v_bob);  -- idempotente, sem segunda linha de auditoria
  perform teste.ok((select count(*) from public.agenda_listar_editores() where perfil_id = v_bob) = 1, 'lista de editores');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'agenda_editor_concedido' and alvo_id = v_bob::text) = 1, 'auditoria da concessão (uma só)');

  -- ===== Editor: rascunho, validações, salvar =====
  perform teste.como(v_bob);
  perform teste.ok(public.agenda_sou_editor() = true, 'editor reconhecido');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('outro', %L)$q$, v_hoje), 'tipo_invalido');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_hoje - 40), 'data_invalida');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_hoje + 5), 'data_invalida');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('especial', %L)$q$, v_hoje), 'titulo_invalido');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('especial', %L, %L)$q$, v_hoje, E'linha1\nlinha2'), 'titulo_invalido');
  v_d1 := public.agenda_criar_rascunho('diaria', v_dia);
  perform teste.ok(v_d1 is not null, 'rascunho criado');

  -- Links fora do Núcleo são descartados (e contados); o resto fica.
  v_r := public.agenda_salvar_rascunho(v_d1, v_dados);
  perform teste.ok((v_r ->> 'links_descartados')::int = 1, 'um link descartado');
  v_j := public.agenda_editor_obter(v_d1);
  perform teste.ok(v_j ->> 'estado' = 'rascunho' and jsonb_array_length(v_j -> 'itens') = 3 and jsonb_array_length(v_j -> 'blocos') = 2, 'rascunho salvo');
  perform teste.ok((v_j -> 'quiz' ->> 'correta')::int = 1, 'editor vê o gabarito');
  perform teste.ok((v_j -> 'itens' -> 0 ->> 'link') = v_link_ok and (v_j -> 'itens' -> 1 -> 'link') = 'null'::jsonb, 'link bom fica, link ruim vira null');
  perform teste.ok((v_j -> 'itens' -> 0 ->> 'destaque') = 'true', 'destaque gravado');

  -- Entradas inválidas (nada é gravado: o conteúdo anterior permanece).
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, '[]'::jsonb)$q$, v_d1), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"itens":[{"secao":"x","titulo":"a"}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"itens":[{"secao":"clipping","titulo":""}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"itens":[{"secao":"clipping","titulo":"a\nb"}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"blocos":[{"secao":"corpo","tipo":"paragrafo","conteudo":{"texto":"a"}}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"blocos":[{"secao":"hoje","tipo":"html","conteudo":{"texto":"a"}}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"blocos":[{"secao":"hoje","tipo":"paragrafo","conteudo":{"texto":"a","extra":1}}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"quiz":{"pergunta":"p","alternativas":["a"],"correta":0}}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"quiz":{"pergunta":"p","alternativas":["a","b"],"correta":2}}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"quiz":{"pergunta":"p","alternativas":["a","b","c","d","e","f","g"],"correta":0}}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"itens":[{"secao":"clipping","titulo":"a","destaque":"talvez"}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"data":"2020-01-01"}'), 'data_invalida');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, '{"data":"nao-e-data"}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, jsonb_build_object('itens', (select jsonb_agg(jsonb_build_object('secao', 'clipping', 'titulo', 'x' || g)) from generate_series(1, 121) g))::text), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, gen_random_uuid(), '{}'), 'edicao_invalida');
  perform teste.ok(jsonb_array_length(public.agenda_editor_obter(v_d1) -> 'itens') = 3, 'conteúdo anterior intacto depois de erros');

  -- Texto com marca de inversão de leitura e HTML: o primeiro é recusado; o segundo é só texto (a interface escapa).
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_d1, jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('secao', 'clipping', 'titulo', 'abc' || chr(8238) || 'def')))::text), 'dados_invalidos');
  v_r := public.agenda_salvar_rascunho(v_d1, v_dados);  -- volta ao conteúdo bom
  perform teste.voltar();

  -- ===== Restrições do próprio banco (mesmo se uma função errasse) =====
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 50, 't', 'http://nucleo.grupocriar.com.br/x')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 51, 't', 'https://nucleo.grupocriar.com.br.evil.com/x')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 52, 't', 'https://nucleo.grupocriar.com.br@evil.com/x')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 53, 't', 'https://nucleo.grupocriar.com.br:8443/x')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 54, 't', 'javascript:alert(1)')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_item (edicao_id, secao, ordem, titulo, link) values (%L, 'clipping', 55, 't', 'https://nucleo.grupocriar.com.br/a"onmouseover="x')$q$, v_d1), 'check');
  perform teste.erro(format($q$insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo) values (%L, 'hoje', 50, 'tabela', %L::jsonb)$q$, v_d1, '{"colunas":["a","b","c","d","e"],"linhas":[["1","2","3","4","5"]]}'), 'check');
  perform teste.erro(format($q$insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo) values (%L, 'hoje', 51, 'tabela', %L::jsonb)$q$, v_d1, '{"colunas":["a","b"],"linhas":[["1"]]}'), 'check');
  perform teste.erro(format($q$insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo) values (%L, 'hoje', 52, 'lista', %L::jsonb)$q$, v_d1, jsonb_build_object('itens', (select jsonb_agg('i' || g) from generate_series(1, 31) g))::text), 'check');
  perform teste.erro(format($q$insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo) values (%L, 'hoje', 53, 'titulo', %L::jsonb)$q$, v_d1, '{"texto":"a","nivel":9}'), 'check');
  insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo)
  values (v_d1, 'hoje', 60, 'tabela', '{"colunas":["Alteração","Impacto"],"linhas":[["a","b"],["c",""]]}'::jsonb);
  delete from public.agenda_bloco where edicao_id = v_d1 and ordem = 60;

  -- ===== Rascunho invisível a quem não edita (IDOR por id) =====
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.agenda_listar() where id = v_d1) = 0, 'rascunho fora da lista do membro');
  perform teste.ok((select count(*) from public.agenda_hoje() where id = v_d1) = 0, 'rascunho fora do cartão de hoje');
  perform teste.erro(format($q$select public.agenda_obter(%L)$q$, v_d1), 'edicao_nao_encontrada');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 1)$q$, v_d1), 'quiz_indisponivel');
  perform teste.erro(format($q$select public.agenda_editor_obter(%L)$q$, v_d1), 'sem_permissao');
  perform teste.voltar();

  -- ===== Publicar =====
  perform teste.como(v_bob);
  v_rasc := public.agenda_criar_rascunho('diaria', v_dia2);
  perform teste.erro(format($q$select public.agenda_publicar(%L)$q$, v_rasc), 'edicao_vazia');
  perform teste.erro(format($q$select public.agenda_publicar(%L)$q$, gen_random_uuid()), 'edicao_invalida');
  perform public.agenda_excluir(v_rasc);
  v_pub := public.agenda_publicar(v_d1);
  perform teste.ok((v_pub ->> 'substituida') = 'false' and (v_pub ->> 'id')::uuid = v_d1, 'publicada');
  perform teste.erro(format($q$select public.agenda_publicar(%L)$q$, v_d1), 'edicao_invalida');  -- já publicada
  perform teste.voltar();
  perform teste.ok((select estado = 'publicada' and publicada_por = v_bob and expira_em > now() from public.agenda_edicao where id = v_d1), 'estado e prazo');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'agenda_publicada' and alvo_id = v_d1::text and ator = v_bob) = 1, 'auditoria da publicação');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'agenda_excluida' and alvo_id = v_rasc::text) = 1, 'auditoria da exclusão');
  -- Aviso no sino: membros ativos recebem; quem publicou e o suspenso não.
  perform teste.ok((select count(*) from public.notificacao where agenda_id = v_d1 and destinatario_id in (v_ana, v_cris, v_adm, v_ext) and tipo = 'agenda') = 4, 'aviso para membros ativos');
  perform teste.ok((select count(*) from public.notificacao where agenda_id = v_d1 and destinatario_id in (v_bob, v_sus)) = 0, 'sem aviso para quem publicou nem para suspenso');
  perform teste.ok((select texto from public.notificacao where agenda_id = v_d1 and destinatario_id = v_ana) = 'Nova Agenda Diária: ' || to_char(v_dia, 'DD/MM/YYYY'), 'texto do aviso');

  -- ===== Leitura pelo membro: sem gabarito antes de responder =====
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.agenda_listar() where id = v_d1 and tem_quiz and not respondida) = 1, 'aparece na lista');
  perform teste.ok((select count(*) from public.agenda_listar('especial') where id = v_d1) = 0, 'filtro por tipo');
  perform teste.erro($q$select * from public.agenda_listar('x')$q$, 'tipo_invalido');
  v_j := public.agenda_obter(v_d1);
  perform teste.ok(v_j ->> 'estado' = 'publicada' and jsonb_array_length(v_j -> 'itens') = 3, 'membro lê a edição');
  perform teste.ok(not (v_j -> 'quiz' ? 'correta') and not (v_j -> 'quiz' ? 'resposta') and not (v_j -> 'quiz' ? 'explicacao'), 'gabarito e explicação ocultos antes de responder');
  perform teste.ok(position('"correta"' in v_j::text) = 0 and position('É a segunda' in v_j::text) = 0, 'nada do gabarito no JSON inteiro');
  perform teste.ok((select respondidas = 0 and acertos = 0 from public.agenda_meu_placar()), 'placar zerado');
  perform teste.voltar();

  -- ===== Quiz =====
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 4)$q$, v_d1), 'escolha_invalida');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, -1)$q$, v_d1), 'escolha_invalida');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, null)$q$, v_d1), 'escolha_invalida');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 1)$q$, gen_random_uuid()), 'quiz_indisponivel');
  v_r := public.agenda_responder_quiz(v_d1, 1);
  perform teste.ok((v_r ->> 'acertou') = 'true' and (v_r ->> 'correta') = '1' and (v_r ->> 'ja_respondida') = 'false' and (v_r ->> 'respondidas') = '1' and (v_r ->> 'acertos') = '1', 'acertou e contou');
  perform teste.ok((v_r ->> 'explicacao') = 'É a segunda.', 'explicação só depois');
  v_r := public.agenda_responder_quiz(v_d1, 0);  -- segunda tentativa (outra aba): devolve a primeira, não altera nada
  perform teste.ok((v_r ->> 'ja_respondida') = 'true' and (v_r ->> 'escolhida') = '1' and (v_r ->> 'acertou') = 'true' and (v_r ->> 'respondidas') = '1' and (v_r ->> 'acertos') = '1', 'segunda resposta não conta');
  v_j := public.agenda_obter(v_d1);
  perform teste.ok((v_j -> 'quiz' -> 'resposta' ->> 'correta') = '1' and (v_j -> 'quiz' -> 'resposta' ->> 'acertou') = 'true', 'depois de responder aparece a resposta');
  perform teste.ok((select count(*) from public.agenda_listar() where id = v_d1 and respondida) = 1, 'lista marca respondida');
  perform teste.erro(format($q$select * from public.agenda_quiz_resposta where edicao_id = %L$q$, v_d1), 'permission denied');
  perform teste.voltar();

  perform teste.como(v_cris);
  v_r := public.agenda_responder_quiz(v_d1, 3);
  perform teste.ok((v_r ->> 'acertou') = 'false' and (v_r ->> 'correta') = '1' and (v_r ->> 'respondidas') = '1' and (v_r ->> 'acertos') = '0', 'errou e contou só a resposta');
  -- Ninguém vê a resposta dos outros.
  perform teste.ok((public.agenda_obter(v_d1) -> 'quiz' -> 'resposta' ->> 'escolhida') = '3', 'cada um vê só a própria');
  perform teste.voltar();

  -- ===== Anonimização de quem respondeu e editava: respostas, placar e permissão somem =====
  perform teste.como(v_adm, 'aal2');
  perform public.agenda_conceder_editor(v_ext);
  perform teste.voltar();
  perform teste.como(v_ext);
  perform teste.ok((public.agenda_responder_quiz(v_d1, 1) ->> 'acertos') = '1', 'ext respondeu');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.agenda_placar where perfil_id = v_ext) = 1 and (select count(*) from public.agenda_editor where perfil_id = v_ext) = 1, 'ext tem placar e permissão');
  update public.perfil set anonimizado_em = now() where id = v_ext;
  perform teste.ok((select count(*) from public.agenda_placar where perfil_id = v_ext) = 0, 'anonimizar apaga o placar');
  perform teste.ok((select count(*) from public.agenda_quiz_resposta where perfil_id = v_ext) = 0, 'anonimizar apaga as respostas');
  perform teste.ok((select count(*) from public.agenda_editor where perfil_id = v_ext) = 0, 'anonimizar apaga a permissão de editor');

  -- ===== Aviso no sino com o id da edição =====
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.listar_notificacoes(null, null, 50) n where n.agenda_id = v_d1 and n.tipo = 'agenda') = 1, 'sino devolve o id da edição');
  perform teste.voltar();

  -- ===== Hoje (cartão do feed) e Especial =====
  perform teste.como(v_bob);
  v_esp := public.agenda_criar_rascunho('especial', v_hoje, 'PL 8085/2026');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_esp, '{"itens":[{"secao":"clipping","titulo":"a"}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_esp, '{"blocos":[{"secao":"hoje","tipo":"paragrafo","conteudo":{"texto":"a"}}]}'), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_salvar_rascunho(%L, %L::jsonb)$q$, v_esp, '{"quiz":{"pergunta":"p","alternativas":["a","b"],"correta":0}}'), 'dados_invalidos');
  perform public.agenda_salvar_rascunho(v_esp, jsonb_build_object(
    'titulo', 'PL 8085/2026', 'subtitulo', 'Mudanças em discussão',
    'blocos', jsonb_build_array(
      jsonb_build_object('secao', 'corpo', 'tipo', 'titulo', 'conteudo', jsonb_build_object('texto', '1. O que muda', 'nivel', 2)),
      jsonb_build_object('secao', 'corpo', 'tipo', 'paragrafo', 'conteudo', jsonb_build_object('texto', E'Texto livre.\nSegunda linha.')),
      jsonb_build_object('secao', 'corpo', 'tipo', 'lista', 'conteudo', jsonb_build_object('itens', jsonb_build_array('um', 'dois'))),
      jsonb_build_object('secao', 'corpo', 'tipo', 'tabela', 'conteudo', jsonb_build_object('colunas', jsonb_build_array('Alteração', 'Impacto'), 'linhas', jsonb_build_array(jsonb_build_array('a', 'b')))))));
  perform public.agenda_publicar(v_esp);
  -- Várias Especiais na mesma data são permitidas.
  v_d2 := public.agenda_criar_rascunho('especial', v_hoje, 'Segunda Especial do dia');
  perform public.agenda_salvar_rascunho(v_d2, '{"blocos":[{"secao":"corpo","tipo":"paragrafo","conteudo":{"texto":"Outra edição."}}]}'::jsonb);
  perform public.agenda_publicar(v_d2);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.agenda_hoje() where id in (v_esp, v_d2)) = 2, 'duas Especiais de hoje no cartão');
  perform teste.ok((select count(*) from public.agenda_listar('especial') where id in (v_esp, v_d2)) = 2, 'duas Especiais na lista');
  v_j := public.agenda_obter(v_esp);
  perform teste.ok(v_j ->> 'tipo' = 'especial' and v_j ->> 'subtitulo' = 'Mudanças em discussão' and jsonb_array_length(v_j -> 'blocos') = 4 and v_j -> 'quiz' = 'null'::jsonb, 'Especial lida com blocos e sem quiz');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 0)$q$, v_esp), 'quiz_indisponivel');
  if v_dia = v_hoje then
    perform teste.ok((select secoes @> array['hoje', 'clipping', 'saude', 'quiz'] from public.agenda_hoje() where id = v_d1), 'cartão do feed lista as seções da Diária');
  end if;
  perform teste.voltar();

  -- Excluir uma edição publicada leva os avisos junto.
  perform teste.como(v_bob);
  perform public.agenda_excluir(v_d2);
  perform teste.erro(format($q$select public.agenda_excluir(%L)$q$, v_d2), 'edicao_nao_encontrada');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.notificacao where agenda_id = v_d2) = 0, 'avisos saem com a edição');

  -- ===== Substituir uma Diária: mesmo id, mesmos avisos, placar recalculado =====
  perform teste.como(v_bob);
  v_d3 := public.agenda_criar_rascunho('diaria', v_dia);
  perform public.agenda_salvar_rascunho(v_d3, jsonb_build_object(
    'itens', jsonb_build_array(jsonb_build_object('secao', 'clipping', 'titulo', 'Só uma notícia nova')),
    'quiz', jsonb_build_object('pergunta', 'Nova pergunta?', 'alternativas', jsonb_build_array('X', 'Y'), 'correta', 0)));
  perform teste.erro(format($q$select public.agenda_publicar(%L)$q$, v_d3), 'data_ocupada');
  perform teste.erro(format($q$select public.agenda_publicar(%L, false)$q$, v_d3), 'data_ocupada');
  v_pub := public.agenda_publicar(v_d3, true);
  perform teste.ok((v_pub ->> 'substituida') = 'true' and (v_pub ->> 'id')::uuid = v_d1, 'substituição mantém o id');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.agenda_edicao where id = v_d3) = 0, 'rascunho consumido');
  perform teste.ok((select count(*) from public.agenda_item where edicao_id = v_d1) = 1, 'conteúdo novo no lugar do antigo');
  perform teste.ok((select count(*) from public.notificacao where agenda_id = v_d1 and destinatario_id in (v_ana, v_cris, v_adm, v_ext, v_bob, v_sus)) = 4, 'sem novos avisos (os 4 de antes: ana, cris, adm, ext)');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'agenda_substituida' and alvo_id = v_d1::text) = 1, 'auditoria da substituição');
  -- Ana tinha marcado a opção 1 (certa antes); com o novo gabarito (0) passa a errada: acertos 1 -> 0.
  perform teste.como(v_ana);
  perform teste.ok((select respondidas = 1 and acertos = 0 from public.agenda_meu_placar()), 'placar da Ana recalculado');
  perform teste.ok((public.agenda_obter(v_d1) -> 'quiz' -> 'resposta' ->> 'acertou') = 'false', 'resposta da Ana corrigida');
  perform teste.voltar();
  -- Segunda substituição: gabarito 3 na pergunta de 4 opções; a Cris (marcou 3) passa a acertar.
  perform teste.como(v_bob);
  v_d3 := public.agenda_criar_rascunho('diaria', v_dia);
  perform public.agenda_salvar_rascunho(v_d3, jsonb_build_object(
    'itens', jsonb_build_array(jsonb_build_object('secao', 'clipping', 'titulo', 'Terceira versão')),
    'quiz', jsonb_build_object('pergunta', 'Pergunta de novo?', 'alternativas', jsonb_build_array('a', 'b', 'c', 'd'), 'correta', 3)));
  perform public.agenda_publicar(v_d3, true);
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select respondidas = 1 and acertos = 1 from public.agenda_meu_placar()), 'placar da Cris recalculado');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select respondidas = 1 and acertos = 0 from public.agenda_meu_placar()), 'placar da Ana segue errado');
  perform teste.voltar();
  -- Terceira: sem quiz. As respostas dessa edição somem e saem do placar.
  perform teste.como(v_bob);
  v_d3 := public.agenda_criar_rascunho('diaria', v_dia);
  perform public.agenda_salvar_rascunho(v_d3, jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('secao', 'saude', 'titulo', 'Sem quiz hoje'))));
  perform public.agenda_publicar(v_d3, true);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.agenda_quiz_resposta where edicao_id = v_d1) = 0, 'respostas saem junto do quiz');
  perform teste.como(v_ana);
  perform teste.ok((select respondidas = 0 and acertos = 0 from public.agenda_meu_placar()), 'placar da Ana sem a resposta que sumiu');
  perform teste.ok(public.agenda_obter(v_d1) -> 'quiz' = 'null'::jsonb, 'edição sem quiz');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 0)$q$, v_d1), 'quiz_indisponivel');
  perform teste.voltar();

  -- ===== Quiz: o placar sobrevive à limpeza; a edição, não =====
  perform teste.como(v_bob);
  v_d3 := public.agenda_criar_rascunho('diaria', v_dia2);
  perform public.agenda_salvar_rascunho(v_d3, jsonb_build_object(
    'itens', jsonb_build_array(jsonb_build_object('secao', 'clipping', 'titulo', 'Outro dia')),
    'quiz', jsonb_build_object('pergunta', 'Qual?', 'alternativas', jsonb_build_array('a', 'b', 'c'), 'correta', 2)));
  perform public.agenda_publicar(v_d3);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.agenda_responder_quiz(v_d3, 2);
  perform teste.ok((select respondidas = 1 and acertos = 1 from public.agenda_meu_placar()), 'Ana acertou a edição do outro dia');
  perform teste.voltar();

  -- Vencida: some da leitura na hora (sem esperar a limpeza), e a limpeza apaga de verdade.
  update public.agenda_edicao set expira_em = now() - interval '1 minute' where id = v_d3;
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.agenda_listar() where id = v_d3) = 0, 'vencida some da lista');
  perform teste.erro(format($q$select public.agenda_obter(%L)$q$, v_d3), 'edicao_nao_encontrada');
  perform teste.erro(format($q$select public.agenda_responder_quiz(%L, 0)$q$, v_d3), 'quiz_indisponivel');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.agenda_editor_obter(%L)$q$, v_d3), 'edicao_nao_encontrada');
  perform teste.ok((select count(*) from public.agenda_editor_listar() where id = v_d3) = 0, 'vencida some da lista do editor');
  perform teste.voltar();
  perform teste.ok(private.agenda_limpar() >= 1, 'limpeza apagou ao menos a vencida');
  perform teste.ok((select count(*) from public.agenda_edicao where id = v_d3) = 0, 'edição apagada de verdade');
  perform teste.ok((select count(*) from public.agenda_item where edicao_id = v_d3) = 0, 'itens apagados');
  perform teste.ok((select count(*) from public.agenda_quiz where edicao_id = v_d3) = 0 and (select count(*) from public.agenda_quiz_gabarito where edicao_id = v_d3) = 0, 'quiz e gabarito apagados');
  perform teste.ok((select count(*) from public.agenda_quiz_resposta where edicao_id = v_d3) = 0, 'respostas apagadas');
  perform teste.ok((select count(*) from public.notificacao where agenda_id = v_d3) = 0, 'avisos apagados');
  perform teste.como(v_ana);
  perform teste.ok((select respondidas = 1 and acertos = 1 from public.agenda_meu_placar()), 'placar permanece depois da limpeza');
  perform teste.voltar();

  -- ===== Revogar: o editor perde tudo na hora; suspenso também =====
  perform teste.como(v_adm, 'aal2');
  perform public.agenda_revogar_editor(v_bob);
  perform public.agenda_revogar_editor(v_bob);  -- idempotente
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'agenda_editor_revogado' and alvo_id = v_bob::text) = 1, 'auditoria da revogação (uma só)');
  perform teste.como(v_bob);
  perform teste.ok(public.agenda_sou_editor() = false, 'ex-editor não edita');
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_dia), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_publicar(%L, true)$q$, v_d1), 'sem_permissao');
  perform teste.erro(format($q$select public.agenda_excluir(%L)$q$, v_d1), 'sem_permissao');
  perform teste.ok((select count(*) from public.agenda_listar() where id = v_d1) = 1, 'segue lendo como membro');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.agenda_conceder_editor(v_bob);
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_bob;
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.agenda_criar_rascunho('diaria', %L)$q$, v_dia), 'sem_permissao');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
