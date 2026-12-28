-- Testes SQL das fotos da Agenda Diária (ticket 65). Transação revertida; termina com TESTES_OK_REVERTIDO.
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
    if sqlerrm !~ p_esperado then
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

-- Primeira data livre (sem Diária publicada) no intervalo, para não esbarrar em edição real. Null se não houver.
create function teste.data_livre(p_de integer, p_ate integer) returns date language sql as $$
  select d::date from generate_series(private.agenda_hoje() + p_de, private.agenda_hoje() + p_ate, interval '1 day') d
   where not exists (select 1 from public.agenda_edicao e where e.tipo = 'diaria' and e.estado = 'publicada' and e.data = d::date)
   order by d limit 1;
$$;

-- Um WebP "mínimo" para o teste: cabeçalho RIFF....WEBP e 16 bytes no total (o banco só confere o contêiner).
create function teste.webp() returns text language sql as $$
  select encode(decode('52494646','hex') || decode('00000000','hex') || decode('57454250','hex') || decode('00000000','hex'), 'base64');
$$;

-- Salva um rascunho de Diária com um bloco de texto e, se vier, a lista de metadados das fotos.
create function teste.salvar(p_id uuid, p_fotos jsonb default null) returns jsonb language plpgsql as $$
declare v_d jsonb := jsonb_build_object(
  'titulo', 'Agenda Diária',
  'blocos', jsonb_build_array(jsonb_build_object('secao', 'hoje', 'tipo', 'paragrafo', 'conteudo', jsonb_build_object('texto', 'Texto de teste.'))));
begin
  if p_fotos is not null then v_d := v_d || jsonb_build_object('fotos', p_fotos); end if;
  return public.agenda_salvar_rascunho(p_id, v_d);
end $$;

-- Ids das fotos do rascunho, na ordem, como o editor os recebe.
create function teste.ids_fotos(p_id uuid) returns uuid[] language sql as $$
  select coalesce(array_agg((f ->> 'id')::uuid order by n), '{}') from jsonb_array_elements(public.agenda_editor_obter(p_id) -> 'fotos') with ordinality t(f, n);
$$;

grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ed uuid; v_ed2 uuid; v_ana uuid; v_sus uuid;
  v_data date := teste.data_livre(-28, 1);
  v_d1 uuid; v_d2 uuid; v_d3 uuid; v_d4 uuid; v_esp uuid; v_pub uuid; v_r jsonb;
  v_ids uuid[]; v_ids2 uuid[]; v_b64 text := teste.webp();
begin
  v_adm := teste.membro('adm.ft@teste.invalid', 'adm.ft');
  v_ed := teste.membro('ed.ft@teste.invalid', 'ed.ft');
  v_ed2 := teste.membro('ed2.ft@teste.invalid', 'ed2.ft');
  v_ana := teste.membro('ana.ft@teste.invalid', 'ana.ft');
  v_sus := teste.membro('sus.ft@teste.invalid', 'sus.ft');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.ok(v_data is not null, 'há uma data livre para o teste');
  perform teste.como(v_adm, 'aal2');
  perform public.agenda_conceder_editor(v_ed);
  perform public.agenda_conceder_editor(v_ed2);
  perform teste.voltar();

  -- ===== A tabela: RLS ligada e nenhum privilégio direto =====
  perform teste.ok((select relrowsecurity from pg_class where oid = 'private.agenda_foto'::regclass), 'RLS ligada na tabela de fotos');
  perform teste.ok(not has_table_privilege('authenticated', 'private.agenda_foto', 'select')
                   and not has_table_privilege('anon', 'private.agenda_foto', 'select')
                   and not has_table_privilege('authenticated', 'private.agenda_foto', 'insert'), 'sem privilégio direto na tabela');
  perform teste.ok(not has_function_privilege('anon', 'public.agenda_importar_fotos(uuid,jsonb,uuid)', 'execute')
                   and not has_function_privilege('anon', 'public.agenda_ler_foto(uuid,uuid)', 'execute'), 'anon sem execute');

  -- ===== Anônimo, membro comum e suspenso =====
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, '[]'::jsonb)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.agenda_ler_foto(%L, %L)$q$, gen_random_uuid(), gen_random_uuid()), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from private.agenda_foto', 'permission denied');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, '[]'::jsonb)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.erro(format($q$select public.agenda_ler_foto(%L, %L)$q$, gen_random_uuid(), gen_random_uuid()), 'sem_permissao');
  perform teste.voltar();

  -- ===== Importar: só editor, no próprio rascunho de Diária, uma vez =====
  perform teste.como(v_ed);
  v_d1 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform teste.ok(public.agenda_importar_fotos(v_d1, jsonb_build_array(
    jsonb_build_object('webp', v_b64, 'vertical', true, 'legenda', ''),
    jsonb_build_object('webp', v_b64, 'vertical', false, 'legenda', ''),
    jsonb_build_object('webp', v_b64, 'vertical', false, 'legenda', ''))) = 3, 'três fotos importadas');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, jsonb_build_array(jsonb_build_object('webp', %L, 'vertical', true)))$q$, v_d1, v_b64), 'edicao_invalida');
  v_d2 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, jsonb_build_array(jsonb_build_object('webp', %L, 'vertical', true)))$q$, v_d2,
                            encode('não é webp, só texto comprido', 'base64')), 'violates check constraint');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, '[]'::jsonb)$q$, v_d2), 'dados_invalidos');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, (select jsonb_agg(jsonb_build_object('webp', %L, 'vertical', true)) from generate_series(1, 9)))$q$, v_d2, v_b64), 'dados_invalidos');
  v_esp := public.agenda_criar_rascunho('especial', v_data, 'Especial de teste');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, jsonb_build_array(jsonb_build_object('webp', %L, 'vertical', true)))$q$, v_esp, v_b64), 'edicao_invalida');
  perform teste.voltar();

  -- O rascunho é de ed: outro editor não importa nele, e o membro não lê foto de rascunho.
  perform teste.como(v_ed2);
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, jsonb_build_array(jsonb_build_object('webp', %L, 'vertical', true)))$q$, v_d2, v_b64), 'edicao_invalida');
  v_ids := teste.ids_fotos(v_d1);
  perform teste.ok(cardinality(v_ids) = 3, 'o editor vê os metadados das 3 fotos do rascunho');
  perform teste.ok(public.agenda_ler_foto(v_d1, v_ids[1]) = v_b64, 'o editor lê a imagem do rascunho');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok(public.agenda_ler_foto(v_d1, v_ids[1]) is null, 'membro não lê foto de rascunho');
  perform teste.erro(format($q$select public.agenda_obter(%L)$q$, v_d1), 'edicao_nao_encontrada');
  perform teste.voltar();

  -- ===== Salvar: a lista de metadados tem de ser a da edição inteira =====
  perform teste.como(v_ed);
  perform teste.erro(format($q$select teste.salvar(%L, '[]'::jsonb)$q$, v_d1), 'dados_invalidos');
  perform teste.erro(format($q$select teste.salvar(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'legenda', 'a', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'b', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'c', 'incluir', true)))$q$, v_d1, v_ids[1], v_ids[2], gen_random_uuid()), 'dados_invalidos');
  perform teste.erro(format($q$select teste.salvar(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'legenda', 'a', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'b', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'c', 'incluir', true)))$q$, v_d1, v_ids[1], v_ids[1], v_ids[2]), 'dados_invalidos');
  perform teste.erro(format($q$select teste.salvar(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'legenda', %L, 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'b', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'c', 'incluir', true)))$q$, v_d1, v_ids[1], repeat('x', 241), v_ids[2], v_ids[3]), 'dados_invalidos');
  perform teste.erro(format($q$select teste.salvar(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'legenda', E'duas\nlinhas', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'b', 'incluir', true),
    jsonb_build_object('id', %L, 'legenda', 'c', 'incluir', true)))$q$, v_d1, v_ids[1], v_ids[2], v_ids[3]), 'dados_invalidos');

  -- Reordena (3, 1, 2), inclui as duas primeiras e deixa a segunda sem legenda: salva, mas não publica.
  perform teste.salvar(v_d1, jsonb_build_array(
    jsonb_build_object('id', v_ids[3], 'legenda', '', 'incluir', false),
    jsonb_build_object('id', v_ids[1], 'legenda', 'Primeira legenda', 'incluir', true),
    jsonb_build_object('id', v_ids[2], 'legenda', '', 'incluir', true)));
  v_ids2 := teste.ids_fotos(v_d1);
  perform teste.ok(v_ids2 = array[v_ids[3], v_ids[1], v_ids[2]], 'a ordem salva é a enviada');
  perform teste.erro(format($q$select public.agenda_publicar(%L, false)$q$, v_d1), 'dados_invalidos');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.agenda_foto where edicao_id = v_d1) = 3, 'o rascunho guarda as três (a recusa não apagou nada)');

  -- ===== Publicar: só as incluídas ficam, e só elas são legíveis =====
  perform teste.como(v_ed);
  perform teste.salvar(v_d1, jsonb_build_array(
    jsonb_build_object('id', v_ids[3], 'legenda', '', 'incluir', false),
    jsonb_build_object('id', v_ids[1], 'legenda', 'Primeira legenda', 'incluir', true),
    jsonb_build_object('id', v_ids[2], 'legenda', 'Segunda legenda', 'incluir', true)));
  v_r := public.agenda_publicar(v_d1, false);
  v_pub := (v_r ->> 'id')::uuid;
  perform teste.ok(v_pub = v_d1 and not (v_r ->> 'substituida')::boolean, 'publicada com o mesmo id');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.agenda_foto where edicao_id = v_pub) = 2, 'a descartada saiu na publicação');
  perform teste.ok(not exists (select 1 from private.agenda_foto where id = v_ids[3]), 'a foto descartada não existe mais');
  perform teste.como(v_ana);
  perform teste.ok(public.agenda_ler_foto(v_pub, v_ids[1]) = v_b64, 'membro lê a foto publicada');
  perform teste.ok(public.agenda_ler_foto(v_pub, v_ids[3]) is null, 'membro não lê a descartada');
  perform teste.ok(public.agenda_ler_foto(gen_random_uuid(), v_ids[1]) is null, 'foto com a edição trocada não vem');
  perform teste.ok((select jsonb_array_length(public.agenda_obter(v_pub) -> 'fotos')) = 2, 'a edição mostra as 2 fotos');
  perform teste.ok((select bool_and((f ->> 'incluir')::boolean) and count(*) = 2 and bool_and(not (f ? 'webp') and not (f ? 'imagem'))
                      from jsonb_array_elements(public.agenda_obter(v_pub) -> 'fotos') f), 'a montagem só traz metadados');
  perform teste.ok((select (public.agenda_obter(v_pub) -> 'fotos' -> 0 ->> 'legenda') = 'Primeira legenda'), 'a ordem publicada é a salva');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.erro(format($q$select public.agenda_ler_foto(%L, %L)$q$, v_pub, v_ids[1]), 'sem_permissao');
  perform teste.voltar();

  -- ===== Copiar de uma edição (duplicar) =====
  perform teste.como(v_ed);
  v_d3 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, null, %L)$q$, v_d3, v_d3), 'edicao_invalida');
  perform teste.erro(format($q$select public.agenda_importar_fotos(%L, null, %L)$q$, v_d3, v_esp), 'edicao_invalida');
  perform teste.ok(public.agenda_importar_fotos(v_d3, null, v_pub) = 2, 'a cópia traz as duas fotos');
  v_ids2 := teste.ids_fotos(v_d3);
  perform teste.ok(not (v_ids2 && v_ids), 'a cópia tem ids novos');
  perform teste.ok((select bool_and((f ->> 'incluir')::boolean) and bool_and(f ->> 'legenda' <> '') from jsonb_array_elements(public.agenda_editor_obter(v_d3) -> 'fotos') f), 'a cópia mantém seleção e legendas');

  -- ===== Substituir: o conjunto de fotos é trocado e o id publicado se mantém =====
  perform teste.salvar(v_d3, (select jsonb_agg(jsonb_build_object('id', f ->> 'id', 'legenda', 'Nova ' || n, 'incluir', n = 1) order by n)
                                from jsonb_array_elements(public.agenda_editor_obter(v_d3) -> 'fotos') with ordinality t(f, n)));
  perform teste.erro(format($q$select public.agenda_publicar(%L, false)$q$, v_d3), 'data_ocupada');
  v_r := public.agenda_publicar(v_d3, true);
  perform teste.ok((v_r ->> 'id')::uuid = v_pub and (v_r ->> 'substituida')::boolean, 'substituição mantém o id publicado');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.agenda_foto where edicao_id = v_pub) = 1, 'só a foto incluída da nova edição ficou');
  perform teste.ok(not exists (select 1 from private.agenda_foto where id = any (v_ids)), 'as fotos antigas foram trocadas');
  perform teste.ok((select count(*) from private.agenda_foto where edicao_id = v_d3) = 0, 'o rascunho substituído não deixa fotos');
  perform teste.como(v_ana);
  perform teste.ok(public.agenda_ler_foto(v_pub, v_ids[1]) is null, 'foto antiga não é mais legível');
  perform teste.voltar();

  -- Substituir sem fotos remove as anteriores.
  perform teste.como(v_ed);
  v_d4 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform teste.salvar(v_d4);
  v_r := public.agenda_publicar(v_d4, true);
  perform teste.voltar();
  perform teste.ok((select count(*) from private.agenda_foto where edicao_id = v_pub) = 0, 'substituir sem fotos remove as anteriores');

  -- ===== Prazo e exclusão =====
  perform teste.como(v_ed);
  v_d1 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform public.agenda_importar_fotos(v_d1, jsonb_build_array(jsonb_build_object('webp', v_b64, 'vertical', true, 'legenda', '')));
  v_ids := teste.ids_fotos(v_d1);
  perform teste.salvar(v_d1, jsonb_build_array(jsonb_build_object('id', v_ids[1], 'legenda', 'Legenda', 'incluir', true)));
  perform public.agenda_publicar(v_d1, true);
  perform teste.voltar();
  update public.agenda_edicao set expira_em = now() - interval '1 second' where id = v_pub;
  perform teste.como(v_ana);
  perform teste.ok(public.agenda_ler_foto(v_pub, v_ids[1]) is null, 'edição vencida não serve foto, mesmo antes da limpeza');
  perform teste.voltar();
  update public.agenda_edicao set expira_em = now() + interval '1 day' where id = v_pub;
  perform teste.como(v_ed);
  perform public.agenda_excluir(v_pub);
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from private.agenda_foto where edicao_id = v_pub), 'excluir a edição leva as fotos');

  -- Limpeza dos vencidos leva as fotos em cascata.
  perform teste.como(v_ed);
  v_d2 := public.agenda_criar_rascunho('diaria', v_data, null);
  perform public.agenda_importar_fotos(v_d2, jsonb_build_array(jsonb_build_object('webp', v_b64, 'vertical', true, 'legenda', '')));
  perform teste.voltar();
  update public.agenda_edicao set expira_em = now() - interval '1 second' where id = v_d2;
  perform private.agenda_limpar();
  perform teste.ok(not exists (select 1 from private.agenda_foto where edicao_id = v_d2), 'a limpeza de vencidos leva as fotos');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
