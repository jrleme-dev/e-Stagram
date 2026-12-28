-- Testes SQL: aniversários (ticket 69a). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: as migrations 20261228160000_aniversarios_enum.sql e 20261228160100_aniversarios.sql e este arquivo
-- juntos, na mesma transação, e depois confira que não sobrou schema teste, usuário nem convite de teste.
-- Atenção: um valor novo de enum não pode ser usado na transação que o cria. Para rodar tudo numa transação só, troque o literal
-- 'aniversario' (tipo da notificação) por um tipo já existente (por exemplo 'agenda') nos DOIS arquivos (migration e este teste);
-- o valor real é exercitado no deploy, depois de a migration do enum estar commitada.
-- Não supõe tabelas vazias: usa só os ids criados aqui.
begin;

create schema teste;
grant usage on schema teste to anon, authenticated;
create function teste.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is not true then raise exception 'FALHA: %', p_msg; end if; end $$;
create function teste.erro(p_sql text, p_esperado text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm !~ p_esperado then raise exception 'FALHA: esperava erro "%" mas veio "%" em: %', p_esperado, sqlerrm, p_sql; end if;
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
begin perform set_config('role', 'none', true); perform set_config('request.jwt.claims', '', true); end $$;
create function teste.membro(p_email text, p_usuario text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_tok text := 'token-teste-' || p_usuario || '-0123456789abcdef';
begin
  insert into public.convite (email, token_hash, usuario_reservado) values (p_email, extensions.digest(v_tok, 'sha256'), p_usuario);
  insert into auth.users (id, email, raw_user_meta_data) values (v_id, p_email, jsonb_build_object(
    'convite', v_tok, 'usuario', p_usuario, 'nome', initcap(p_usuario), 'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15'));
  return v_id;
end $$;
create function teste.membro_aniv(p_email text, p_usuario text, p_mes text, p_dia text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_tok text := 'token-teste-' || p_usuario || '-0123456789abcdef';
begin
  insert into public.convite (email, token_hash, usuario_reservado) values (p_email, extensions.digest(v_tok, 'sha256'), p_usuario);
  insert into auth.users (id, email, raw_user_meta_data) values (v_id, p_email, jsonb_build_object(
    'convite', v_tok, 'usuario', p_usuario, 'nome', initcap(p_usuario), 'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15',
    'aniversario_mes', p_mes, 'aniversario_dia', p_dia));
  return v_id;
end $$;
create function teste.mutuos(p_a uuid, p_b uuid) returns void language plpgsql as $$
begin
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
end $$;
-- Cartão do aniversariante visto no feed Geral pela pessoa logada (null = não aparece).
create function teste.cartao_no_geral(p_post uuid) returns jsonb language sql as $$
  select aniversario from public.feed_posts('geral', null, null, null, null, 50) where id = p_post
$$;
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cris uuid; v_dani uuid; v_sus uuid; v_eva uuid;
  v_g1 uuid; v_g2 uuid; v_g3 uuid; v_h1 uuid; v_h2 uuid; v_ver uuid;
  v_hoje date := private.agenda_hoje(); v_m integer; v_d integer; v_om integer; v_od integer;
  v_card uuid; v_card2 uuid; v_grupo uuid; v_post_comum uuid := gen_random_uuid();
  v_n integer; v_j jsonb; v_tipo text := 'aniversario'; v_c1 uuid; v_c2 uuid; v_c3 uuid; v_a1 integer; v_a2 integer; v_s1 integer;
begin
  v_m := extract(month from v_hoje); v_d := extract(day from v_hoje);
  v_om := extract(month from v_hoje + 10); v_od := extract(day from v_hoje + 10);
  v_ana := teste.membro('ana.an@teste.invalid', 'ana.an');
  v_bob := teste.membro('bob.an@teste.invalid', 'bob.an');
  v_cris := teste.membro('cris.an@teste.invalid', 'cris.an');
  v_dani := teste.membro('dani.an@teste.invalid', 'dani.an');
  v_sus := teste.membro('sus.an@teste.invalid', 'sus.an');
  v_eva := teste.membro('eva.an@teste.invalid', 'eva.an');
  v_g1 := teste.membro('g1.an@teste.invalid', 'g1.an');
  v_g2 := teste.membro('g2.an@teste.invalid', 'g2.an');
  v_g3 := teste.membro('g3.an@teste.invalid', 'g3.an');
  v_h1 := teste.membro('h1.an@teste.invalid', 'h1.an');
  v_h2 := teste.membro('h2.an@teste.invalid', 'h2.an');
  v_ver := teste.membro('ver.an@teste.invalid', 'ver.an');
  -- Ana é mútua de Bob, Dani e Sus; Cris não segue ninguém. Dani silenciou a Ana (silêncio é dos Instants, vale para o aviso).
  perform teste.mutuos(v_ana, v_bob); perform teste.mutuos(v_ana, v_dani); perform teste.mutuos(v_ana, v_sus);
  insert into public.instant_silenciado (quem_id, silenciado_id) values (v_dani, v_ana);

  -- Tabelas e funções fechadas: anônimo e membro não leem nem gravam as tabelas; anônimo não executa as funções.
  perform teste.como_anonimo();
  perform teste.erro('select public.aniversario_definir(1, 1)', 'permission denied');
  perform teste.erro('select * from public.aniversariantes_do_mes(2026, 1)', 'permission denied');
  perform teste.erro(format('select public.aniversario_marcar_visto(%L)', gen_random_uuid()), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from private.aniversario', 'permission denied');
  perform teste.erro('select * from private.aniversario_cartao', 'permission denied');
  perform teste.erro('select * from private.aniversario_cartao_pessoa', 'permission denied');
  perform teste.erro('select * from private.aniversario_cartao_visto', 'permission denied');
  perform teste.erro('select * from private.aniversario_ano', 'permission denied');
  perform teste.erro('select * from private.aniversario_alteracao', 'permission denied');
  perform teste.erro(format('insert into private.aniversario (perfil_id, mes, dia) values (%L, 1, 1)', v_ana), 'permission denied');
  perform teste.erro(format('select private.aniversario_criar_cartao(array[%L]::uuid[], current_date)', v_ana), 'permission denied');
  perform teste.erro('select private.aniversario_gerar_cartoes()', 'permission denied');
  perform teste.voltar();
  perform teste.ok((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                     where n.nspname = 'private' and c.relname in ('aniversario', 'aniversario_alteracao', 'aniversario_ano', 'aniversario_cartao',
                                                                     'aniversario_cartao_pessoa', 'aniversario_cartao_visto')),
                'RLS ligada nas 6 tabelas');
  perform teste.ok(not has_function_privilege('anon', 'public.aniversario_definir(integer, integer)', 'execute'), 'anon sem execute em aniversario_definir');
  perform teste.ok(not has_function_privilege('authenticated', 'private.aniversario_gerar_cartoes()', 'execute'), 'authenticated sem execute na rotina');

  -- Datas inválidas.
  perform teste.como(v_ana);
  perform teste.erro('select public.aniversario_definir(2, 30)', 'aniversario_invalido');
  perform teste.erro('select public.aniversario_definir(4, 31)', 'aniversario_invalido');
  perform teste.erro('select public.aniversario_definir(13, 1)', 'aniversario_invalido');
  perform teste.erro('select public.aniversario_definir(0, 10)', 'aniversario_invalido');
  perform teste.erro('select public.aniversario_definir(null, 10)', 'aniversario_invalido');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.aniversario where perfil_id = v_ana) = 0, 'inválidas não gravam');
  perform teste.ok((select count(*) from private.aniversario_alteracao where perfil_id = v_ana) = 0, 'inválidas não contam no teto');

  -- Suspenso não define.
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.como(v_sus);
  perform teste.erro(format('select public.aniversario_definir(%s, %s)', v_om, v_od), 'sem_permissao');
  perform teste.voltar();

  -- Ana salva o aniversário de hoje: cartão na hora (exceção do dono), avisos só para os mútuos que não silenciaram.
  perform teste.como(v_ana);
  v_j := public.aniversario_definir(v_m, v_d);
  perform teste.voltar();
  perform teste.ok((v_j ->> 'cartao')::boolean, 'salvar a data de hoje gera o cartão na hora');
  select post_id into v_card from private.aniversario_cartao_pessoa where perfil_id = v_ana;
  perform teste.ok(v_card is not null, 'cartão criado');
  perform teste.ok((select autor_id from public.post where id = v_card) = v_ana, 'autor do cartão individual é a pessoa');
  perform teste.ok((select texto from public.post where id = v_card) = 'Hoje é aniversário de Ana.an', 'texto fixo do sistema');
  perform teste.ok((select count(*) from private.aniversario_ano where perfil_id = v_ana) = 1, 'registro do ano');
  perform teste.ok(exists (select 1 from public.notificacao where destinatario_id = v_bob and ator_id = v_ana and post_id = v_card and tipo::text = v_tipo), 'mútuo é avisado');
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_cris and tipo::text = v_tipo), 'quem não é mútuo não é avisado');
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_dani and tipo::text = v_tipo), 'quem silenciou não é avisado');
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_sus and tipo::text = v_tipo), 'suspenso não é avisado');
  perform teste.ok(not exists (select 1 from public.notificacao where destinatario_id = v_ana and tipo::text = v_tipo), 'a própria pessoa não é avisada');

  -- Quem vê o cartão: Ana (eu), Bob e Dani (mútuos); Cris não, por nenhum caminho.
  perform teste.como(v_bob);
  v_j := teste.cartao_no_geral(v_card);
  perform teste.ok(v_j is not null and v_j -> 'pessoas' -> 0 ->> 'usuario' = 'ana.an' and (v_j -> 'pessoas' -> 0 ->> 'eu')::boolean = false, 'mútuo vê o cartão da Ana no Geral');
  perform teste.ok((v_j ->> 'visto')::boolean = false, 'ainda não viu a animação');
  perform teste.ok(v_j ->> 'dia' = v_hoje::text, 'dia do cartão');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_card, null, null, 1)) = 1, 'detalhe traz o cartão');
  perform teste.ok((select count(*) from public.feed_posts('seguindo', null, null, null, null, 50) where id = v_card) = 0, 'Seguindo não traz o cartão');
  perform teste.ok((select count(*) from public.feed_posts('perfil', v_ana, null, null, null, 50) where id = v_card) = 0, 'perfil não traz o cartão');
  perform teste.ok((select eh_meu from public.feed_posts('geral', null, null, null, null, 50) where id = v_card) = false, 'eh_meu falso para outro');
  perform teste.voltar();
  perform teste.como(v_ana);
  v_j := teste.cartao_no_geral(v_card);
  perform teste.ok(v_j is not null and (v_j -> 'pessoas' -> 0 ->> 'eu')::boolean, 'a própria pessoa vê o cartão (eu = true)');
  perform teste.ok((select eh_meu from public.feed_posts('geral', null, null, null, null, 50) where id = v_card) = false, 'cartão nunca é "meu" (sem menu de autor)');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok(teste.cartao_no_geral(v_card) is null, 'não-mútuo não vê no Geral');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_card, null, null, 1)) = 0, 'não-mútuo não vê no detalhe');
  select count(*) into v_n from public.post where id = v_card;
  perform teste.ok(v_n = 0, 'não-mútuo não lê o post direto na tabela');
  perform teste.erro(format('select public.curtir(%L)', v_card), 'post_nao_encontrado|alvo_nao_encontrado');
  perform teste.erro(format('select public.comentar(%L, %L, %L)', gen_random_uuid(), v_card, 'parabéns'), 'post_nao_encontrado|alvo_nao_encontrado');
  perform teste.erro(format('select public.aniversario_marcar_visto(%L)', v_card), 'alvo_nao_encontrado');
  perform teste.erro(format('select public.aniversario_ocultar_cartao(%L)', v_card), 'alvo_nao_encontrado');
  perform teste.ok((select count(*) from public.listar_comentarios(v_card)) = 0, 'não-mútuo não lista comentários');
  perform teste.ok((select count(*) from public.aniversariantes_do_mes(extract(year from v_hoje)::int, v_m) where perfil_id = v_ana) = 0, 'não-mútuo não vê no menu do mês');
  perform teste.ok((select count(*) from public.aniversario_do_perfil(v_ana)) = 0, 'não-mútuo não vê a data no perfil');
  perform teste.voltar();

  -- A data no perfil e no menu do mês: a própria pessoa e os mútuos.
  perform teste.como(v_bob);
  perform teste.ok((select mes = v_m and dia = v_d from public.aniversario_do_perfil(v_ana)), 'mútuo vê a data no perfil');
  perform teste.ok((select count(*) from public.aniversariantes_do_mes(extract(year from v_hoje)::int, v_m) where perfil_id = v_ana and hoje and post_id = v_card and dia = v_d and not eu) = 1,
                   'menu do mês traz a Ana, hoje, com atalho para o cartão');
  perform teste.erro('select * from public.aniversariantes_do_mes(2026, 13)', 'aniversario_invalido');
  perform teste.erro('select * from public.aniversariantes_do_mes(1900, 1)', 'aniversario_invalido');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.aniversario_do_perfil(v_ana)) = 1, 'a própria pessoa vê a data');
  perform teste.ok((select eu from public.aniversariantes_do_mes(extract(year from v_hoje)::int, v_m) where perfil_id = v_ana), 'menu traz a própria pessoa (eu)');
  perform teste.voltar();

  -- Seguimento mútuo desfeito: o cartão e a data somem para quem deixou de ser mútuo.
  delete from public.seguidor where seguidor_id = v_bob and seguido_id = v_ana;
  perform teste.como(v_bob);
  perform teste.ok(teste.cartao_no_geral(v_card) is null, 'sem mútuo, o cartão some do Geral');
  perform teste.ok((select count(*) from public.aniversario_do_perfil(v_ana)) = 0, 'sem mútuo, a data some do perfil');
  perform teste.voltar();
  perform teste.mutuos(v_ana, v_bob);

  -- "Já viu a animação": vale por pessoa e fica no banco.
  perform teste.como(v_bob);
  perform public.aniversario_marcar_visto(v_card);
  perform public.aniversario_marcar_visto(v_card);
  perform teste.ok((teste.cartao_no_geral(v_card) ->> 'visto')::boolean, 'visto fica registrado para o Bob');
  perform teste.erro(format('select public.aniversario_marcar_visto(%L)', v_post_comum), 'alvo_nao_encontrado');
  perform teste.voltar();
  perform teste.como(v_dani);
  perform teste.ok(not (teste.cartao_no_geral(v_card) ->> 'visto')::boolean, 'visto do Bob não vale para o Dani');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.aniversario_cartao_visto where post_id = v_card) = 1, 'uma linha por pessoa');

  -- Reagir e comentar no cartão: quem enxerga pode; a autora também (os contadores do post continuam atualizando).
  perform teste.como(v_bob);
  perform public.comentar(gen_random_uuid(), v_card, 'Parabéns, Ana!');
  perform public.curtir(v_card);
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.comentar(gen_random_uuid(), v_card, 'Obrigada!');
  perform teste.ok((select count(*) from public.listar_comentarios(v_card)) = 2, 'comentários no cartão visíveis para quem enxerga');
  perform teste.voltar();
  perform teste.ok((select comentarios_total from public.post where id = v_card) = 2 and (select curtidas_total from public.post where id = v_card) = 1, 'contadores do cartão');

  -- O cartão é do sistema: a autora não edita nem remove (usa "ocultar").
  perform teste.como(v_ana);
  perform teste.erro(format('select public.editar_post(%L, %L)', v_card, 'outra coisa'), 'post_nao_encontrado');
  perform teste.erro(format('select public.remover_post(%L)', v_card), 'post_nao_encontrado');
  perform teste.erro(format('update public.post set texto = %L where id = %L', 'x', v_card), 'permission denied');
  perform teste.voltar();
  perform teste.ok((select texto from public.post where id = v_card) = 'Hoje é aniversário de Ana.an' and (select removido_em from public.post where id = v_card) is null, 'cartão intacto');

  -- Teto de 3 alterações em 30 dias, só no banco. A 1ª foi a de hoje; mais duas passam; a 4ª não; igual não conta; apagar não conta.
  perform teste.como(v_ana);
  perform public.aniversario_definir(v_om, v_od);
  perform public.aniversario_definir(v_om, v_od);
  perform public.aniversario_definir(v_m, v_d);
  perform teste.erro(format('select public.aniversario_definir(%s, %s)', v_om, v_od), 'limite_aniversario');
  perform teste.voltar();
  perform teste.ok((select count(*) from private.aniversario_alteracao where perfil_id = v_ana) = 3, 'repetir a mesma data não conta');
  perform teste.ok((select count(*) from private.aniversario_ano where perfil_id = v_ana) = 1 and (select count(*) from private.aniversario_cartao_pessoa where perfil_id = v_ana) = 1,
                   'voltar para hoje não cria segundo cartão no ano');
  update private.aniversario_alteracao set criado_em = now() - interval '31 days' where perfil_id = v_ana;
  perform teste.como(v_ana);
  perform public.aniversario_definir(v_om, v_od);
  perform teste.voltar();
  perform teste.ok((select count(*) from private.aniversario_alteracao where perfil_id = v_ana and criado_em > now() - interval '30 days') = 1, 'passados 30 dias a cota volta');

  -- Apagar a data: some do perfil e do menu, não conta no teto e oculta o cartão do ano.
  perform teste.como(v_ana);
  perform public.aniversario_remover();
  perform teste.voltar();
  perform teste.ok((select count(*) from private.aniversario where perfil_id = v_ana) = 0, 'data apagada');
  perform teste.como(v_bob);
  perform teste.ok(teste.cartao_no_geral(v_card) is null, 'cartão some quando a pessoa apaga a data');
  perform teste.ok((select count(*) from public.aniversario_do_perfil(v_ana)) = 0, 'data não aparece mais');
  perform teste.voltar();

  -- Eva: cartão na hora uma única vez por ano e ocultar o próprio cartão.
  perform teste.mutuos(v_eva, v_bob);
  perform teste.como(v_eva);
  v_j := public.aniversario_definir(v_m, v_d);
  perform teste.ok((v_j ->> 'cartao')::boolean, 'Eva ganha o cartão na hora');
  perform public.aniversario_definir(v_om, v_od);
  v_j := public.aniversario_definir(v_m, v_d);
  perform teste.ok(not (v_j ->> 'cartao')::boolean, 'segunda vez no ano não gera outro cartão');
  perform teste.voltar();
  select post_id into v_card2 from private.aniversario_cartao_pessoa where perfil_id = v_eva;
  perform teste.como(v_bob);
  perform teste.ok(teste.cartao_no_geral(v_card2) is not null, 'Bob vê o cartão da Eva');
  perform teste.voltar();
  perform teste.como(v_eva);
  perform public.aniversario_ocultar_cartao(v_card2);
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok(teste.cartao_no_geral(v_card2) is null, 'cartão ocultado pela pessoa some para os outros');
  perform teste.voltar();

  -- Rotina diária: 3 ou mais viram um cartão agrupado; cada pessoa só vê quem é mútuo dela; é idempotente.
  insert into private.aniversario (perfil_id, mes, dia) values (v_g1, v_m, v_d), (v_g2, v_m, v_d), (v_g3, v_m, v_d);
  perform teste.mutuos(v_ver, v_g1); perform teste.mutuos(v_ver, v_g2);
  perform private.aniversario_gerar_cartoes();
  select c.post_id into v_grupo from private.aniversario_cartao_pessoa c where c.perfil_id = v_g1;
  perform teste.ok(v_grupo is not null and (select count(*) from private.aniversario_cartao_pessoa where post_id = v_grupo) = 3, 'um cartão agrupado com as 3 pessoas');
  perform teste.ok((select texto from public.post where id = v_grupo) = 'Aniversariantes de hoje', 'texto do agrupado');
  perform teste.ok(private.aniversario_gerar_cartoes() = 0, 'rotina é idempotente');
  perform teste.como(v_ver);
  v_j := teste.cartao_no_geral(v_grupo);
  perform teste.ok(jsonb_array_length(v_j -> 'pessoas') = 2, 'o agrupado mostra só quem é mútuo de quem vê');
  perform teste.voltar();
  perform teste.como(v_g1);
  perform public.aniversario_ocultar_cartao(v_grupo);
  perform teste.voltar();
  perform teste.como(v_ver);
  perform teste.ok(jsonb_array_length(teste.cartao_no_geral(v_grupo) -> 'pessoas') = 1, 'ocultar no agrupado tira só o nome da pessoa');
  perform teste.voltar();
  perform teste.como(v_g2);
  perform public.aniversario_ocultar_cartao(v_grupo);
  perform teste.voltar();
  perform teste.como(v_ver);
  perform teste.ok(teste.cartao_no_geral(v_grupo) is null, 'sem ninguém visível, o agrupado some');
  perform teste.voltar();

  -- Rotina com 2 pessoas: um cartão por pessoa.
  delete from private.aniversario where perfil_id in (v_g1, v_g2, v_g3);
  insert into private.aniversario (perfil_id, mes, dia) values (v_h1, v_m, v_d), (v_h2, v_m, v_d);
  perform teste.ok(private.aniversario_gerar_cartoes() = 2, 'duas pessoas geram dois cartões');
  perform teste.ok((select count(distinct post_id) from private.aniversario_cartao_pessoa where perfil_id in (v_h1, v_h2)) = 2, 'cartões separados');

  -- 29/02 nos anos não bissextos cai em 28/02.
  perform teste.ok(private.aniversario_data(2, 29, 2027) = date '2027-02-28', '29/02 em ano comum vira 28/02');
  perform teste.ok(private.aniversario_data(2, 29, 2028) = date '2028-02-29', '29/02 em ano bissexto');
  perform teste.ok(private.aniversario_data(2, 29, 2100) = date '2100-02-28', '2100 não é bissexto');
  perform teste.ok(private.aniversario_data(3, 1, 2027) = date '2027-03-01', 'outras datas não mudam');
  insert into private.aniversario (perfil_id, mes, dia) values (v_cris, 2, 29) on conflict (perfil_id) do nothing;
  perform teste.como(v_cris);
  perform teste.ok((select dia from public.aniversariantes_do_mes(2027, 2) where eu) = 28, 'menu mostra 28/02 em ano comum');
  perform teste.ok((select dia from public.aniversariantes_do_mes(2028, 2) where eu) = 29, 'menu mostra 29/02 em ano bissexto');
  perform teste.voltar();

  -- Suspensa ou anonimizada some das listas; anonimizar apaga a data.
  perform teste.mutuos(v_bob, v_h1); perform teste.mutuos(v_bob, v_h2);
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.aniversariantes_do_mes(extract(year from v_hoje)::int, v_m) where perfil_id = v_h1) = 1, 'mútuo ativo aparece no menu');
  perform teste.voltar();
  update public.perfil set status = 'suspenso' where id = v_h1;
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.aniversariantes_do_mes(extract(year from v_hoje)::int, v_m) where perfil_id = v_h1) = 0, 'suspenso some do menu');
  perform teste.voltar();
  update public.perfil set status = 'desativado', anonimizado_em = now() where id = v_h2;
  perform teste.ok((select count(*) from private.aniversario where perfil_id = v_h2) = 0, 'anonimizar apaga a data');

  -- Limpeza: cartão com mais de 3 dias é apagado (comentários e avisos vão junto); o registro do ano fica.
  select post_id into v_card from private.aniversario_cartao_pessoa where perfil_id = v_eva;
  update private.aniversario_cartao set dia = v_hoje - 4 where post_id = v_card;
  perform teste.ok(private.aniversario_limpar() >= 1, 'limpeza apaga cartão antigo');
  perform teste.ok(not exists (select 1 from public.post where id = v_card), 'post do cartão antigo apagado');
  perform teste.ok(exists (select 1 from private.aniversario_ano where perfil_id = v_eva), 'registro do ano permanece (um cartão por ano)');
  perform teste.ok(exists (select 1 from public.post where id = v_grupo), 'cartão de hoje permanece');

  -- Post comum não é afetado: segue visível para todos, no feed e na leitura direta, e o feed devolve aniversario nulo.
  perform teste.como(v_ana);
  perform public.publicar_post(v_post_comum, 'Post comum de teste');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) where id = v_post_comum and aniversario is null) = 1, 'post comum visível e sem cartão');
  select count(*) into v_n from public.post where id = v_post_comum;
  perform teste.ok(v_n = 1, 'leitura direta de post comum continua igual');
  perform teste.voltar();

  -- Data informada no cadastro: válida vira o aniversário (e some dos metadados); inválida é ignorada sem derrubar o cadastro.
  v_c1 := teste.membro_aniv('c1.an@teste.invalid', 'c1.an', '7', '21');
  v_c2 := teste.membro_aniv('c2.an@teste.invalid', 'c2.an', '2', '30');
  v_c3 := teste.membro_aniv('c3.an@teste.invalid', 'c3.an', 'abc', '5');
  perform teste.ok((select mes = 7 and dia = 21 from private.aniversario where perfil_id = v_c1), 'data do cadastro vira aniversário');
  perform teste.ok(not exists (select 1 from private.aniversario where perfil_id in (v_c2, v_c3)), 'data inválida do cadastro é ignorada');
  perform teste.ok((select count(*) from public.perfil where id in (v_c1, v_c2, v_c3)) = 3, 'cadastro com data inválida não é derrubado');
  perform teste.ok((select count(*) from auth.users where id in (v_c1, v_c2, v_c3) and (raw_user_meta_data ? 'aniversario_mes' or raw_user_meta_data ? 'aniversario_dia')) = 0,
                   'metadados da data são limpos de auth.users');
  perform teste.ok(not has_function_privilege('authenticated', 'private.aniversario_do_cadastro()', 'execute'), 'gatilho do cadastro sem execute');

  -- "Posts novos": o cartão conta para o mútuo no Geral, não conta no Seguindo, e não conta para quem não é mútuo.
  delete from public.seguidor where seguidor_id = v_cris or seguido_id = v_cris;
  insert into private.aniversario (perfil_id, mes, dia) values (v_ana, v_m, v_d) on conflict (perfil_id) do update set mes = v_m, dia = v_d;
  delete from private.aniversario_ano where perfil_id = v_ana;
  perform teste.como(v_bob);
  v_a1 := public.posts_novos('geral', now() - interval '1 hour'); v_s1 := public.posts_novos('seguindo', now() - interval '1 hour');
  perform teste.voltar();
  perform teste.como(v_cris);
  v_a2 := public.posts_novos('geral', now() - interval '1 hour');
  perform teste.voltar();
  perform private.aniversario_gerar_cartoes();
  perform teste.como(v_bob);
  perform teste.ok(public.posts_novos('geral', now() - interval '1 hour') = v_a1 + 1, 'cartão novo conta no Geral para o mútuo');
  perform teste.ok(public.posts_novos('seguindo', now() - interval '1 hour') = v_s1, 'cartão não conta no Seguindo');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok(public.posts_novos('geral', now() - interval '1 hour') = v_a2, 'cartão não conta para quem não é mútuo');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
