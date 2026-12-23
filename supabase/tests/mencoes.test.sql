-- Testes SQL das menções (fatia 12): extração, limites, notificação, push, sugestões e fechamento das tabelas. Transação revertida; imprime TESTES_OK.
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

create function teste.mutuos(p_a uuid, p_b uuid) returns void language plpgsql as $$
begin
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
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
  ana uuid; bia uuid; cai uuid; dan uuid; eva uuid; fabi uuid; gui uuid; hel uuid;
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); p4 uuid := gen_random_uuid();
  v_prep jsonb; v_n integer; v_notif uuid;
begin
  ana := teste.membro('ana-m@teste.local', 'ana.men');
  bia := teste.membro('bia-m@teste.local', 'bia.men');
  cai := teste.membro('cai-m@teste.local', 'cai.men');
  dan := teste.membro('dan-m@teste.local', 'dan.men');
  eva := teste.membro('eva-m@teste.local', 'eva.men');
  fabi := teste.membro('fabi-m@teste.local', 'fabi.men');
  gui := teste.membro('gui-m@teste.local', 'gui.men');
  hel := teste.membro('hel-m@teste.local', 'hel.men');
  -- Desde o ticket 61 só se marca quem é mútuo: a Ana segue e é seguida por todos os que ela marca nos testes abaixo.
  perform teste.mutuos(ana, bia); perform teste.mutuos(ana, cai); perform teste.mutuos(ana, dan); perform teste.mutuos(ana, eva);
  perform teste.mutuos(ana, fabi); perform teste.mutuos(ana, gui); perform teste.mutuos(ana, hel); perform teste.mutuos(bia, hel);

  -- extração pura
  perform teste.ok(private.extrair_mencoes('oi @Bia.Men e @cai.men, veja a@b.com @x @ana.men.') @> array['bia.men','cai.men','ana.men']
                   and cardinality(private.extrair_mencoes('oi @Bia.Men e @cai.men, veja a@b.com @x @ana.men.')) = 3,
                   'extrai só @usuario válidos (sem e-mail, sem curto demais, sem ponto final)');
  perform teste.ok(cardinality(private.extrair_mencoes('@@bia.men @bia..men')) <= 1, 'duplo @ e ponto duplo não passam como duas pessoas');

  -- ===== Anônimo e funções internas fechadas =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.sugerir_mencoes(''a'')', 'permission denied');
  perform teste.erro('select * from public.mencoes_de_posts(array[gen_random_uuid()])', 'permission denied');
  perform teste.erro('select * from public.post_mencao', 'permission denied');
  perform teste.voltar();
  perform teste.como(ana);
  perform teste.erro('select * from public.post_mencao', 'permission denied');
  perform teste.erro('insert into public.post_mencao (post_id, mencionado_id, autor_id) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid())', 'permission denied');
  perform teste.erro('select private.registrar_mencoes(gen_random_uuid(), gen_random_uuid(), ''@bia.men'')', 'permission denied');
  perform teste.erro('select private.extrair_mencoes(''@bia.men'')', 'permission denied');

  -- ===== Publicar marcando quem NÃO sigo: avisa; auto-menção e inexistente são ignoradas =====
  perform public.publicar_post(p1, 'oi @bia.men @ana.men @naoexiste.x e @bia.men de novo');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_mencao where post_id = p1) = 1, 'só a Bia foi marcada (sem auto-menção, sem inexistente, sem duplicata)');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1 and destinatario_id = bia and ator_id = ana) = 1, 'Bia recebeu 1 aviso');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1) = 1, 'ninguém mais recebeu aviso');
  perform teste.ok((select texto from public.notificacao where tipo = 'mencao' and post_id = p1) is null, 'o aviso não carrega o texto do post');

  -- Bia vê no sino, sem conteúdo extra além do trecho já existente
  perform teste.como(bia);
  perform teste.ok(teste.contar($$select * from public.listar_notificacoes() where tipo = 'mencao'$$) = 1, 'Bia vê a menção no sino');
  perform teste.ok(teste.contar($$select * from public.mencoes_de_posts(array['$$ || p1 || $$'::uuid])$$) = 1, 'link: Bia aparece como marcada');
  perform teste.voltar();
  perform teste.como(cai);
  perform teste.ok(teste.contar($$select * from public.listar_notificacoes() where tipo = 'mencao'$$) = 0, 'Cai (IDOR) não vê aviso alheio');
  perform teste.voltar();

  -- ===== Edição: só novas marcações avisam; remover @ tira o link; reaparecer não duplica aviso =====
  perform teste.como(ana);
  perform public.editar_post(p1, 'oi @bia.men e agora @cai.men');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1 and destinatario_id = bia) = 1, 'Bia não recebe segundo aviso');
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1 and destinatario_id = cai) = 1, 'Cai recebeu aviso na edição');
  perform teste.como(ana);
  perform public.editar_post(p1, 'sem ninguém');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_mencao where post_id = p1) = 0, 'removeu os @: sem links');
  perform teste.como(ana);
  perform public.editar_post(p1, 'volta @bia.men');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and post_id = p1 and destinatario_id = bia) = 1, 'aviso por pessoa e post é único');

  -- ===== Limite de 5 pessoas por post =====
  perform teste.como(ana);
  perform teste.erro(format($f$select public.publicar_post(%L, '@bia.men @cai.men @dan.men @eva.men @fabi.men @gui.men')$f$, p2), 'mencoes_excesso');
  perform public.publicar_post(p2, '@bia.men @cai.men @dan.men @eva.men @fabi.men');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post where id = p2) = 1, '5 pessoas passam');

  -- ===== Limite de 30 marcações por dia =====
  -- ana já tem 6 (p1 e p2); 4 posts de apoio x 6 pessoas = 24 -> 30 no total.
  insert into public.post (id, autor_id, texto) select gen_random_uuid(), ana, 'apoio' from generate_series(1, 4);
  insert into public.post_mencao (post_id, mencionado_id, autor_id)
  select po.id, pf, ana from public.post po, unnest(array[bia, cai, dan, eva, fabi, gui]) pf
   where po.autor_id = ana and po.texto = 'apoio';
  perform teste.ok((select count(*) from public.post_mencao where autor_id = ana) = 30, 'ana no teto diário');
  perform teste.como(ana);
  perform teste.erro(format($f$select public.publicar_post(%L, '@hel.men')$f$, p4), 'limite_mencoes');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post where id = p4) = 0, 'post recusado não fica gravado');

  -- ===== Suspenso: não é marcado nem sugerido; marcado e depois suspenso some do link e do push =====
  update public.perfil set status = 'suspenso' where id = hel;
  perform teste.como(bia);
  perform public.publicar_post(gen_random_uuid(), 'oi @hel.men');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('hel')$$) = 0, 'suspenso não é sugerido');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.notificacao where tipo = 'mencao' and destinatario_id = hel) = 0, 'suspenso não é avisado');
  update public.perfil set status = 'suspenso' where id = ana;
  perform teste.como(ana);
  perform teste.erro(format($f$select public.publicar_post(%L, '@bia.men')$f$, gen_random_uuid()), 'sem_permissao');
  perform teste.erro('select * from public.sugerir_mencoes(''b'')', 'sem_permissao');
  perform teste.voltar();
  update public.perfil set status = 'ativo' where id = ana;

  -- ===== Sugestões: quem sigo primeiro, teto de 8, entrada maliciosa vira vazio, sem e-mail =====
  perform teste.mutuos(cai, eva);
  perform teste.como(cai);
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('') where usuario in ('ana.men', 'eva.men')$$) = 2, 'sugere os mútuos');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('') where usuario not in ('ana.men', 'eva.men')$$) = 0, 'não sugere quem não é mútuo');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('')$$) <= 8, 'no máximo 8 sugestões');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('%')$$) = 0, 'curinga % não varre membros');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('a'' or ''1''=''1')$$) = 0, 'injeção vira vazio');
  perform teste.ok(teste.contar($$select * from public.sugerir_mencoes('cai')$$) = 0, 'não sugere a si mesmo');
  perform teste.ok((select count(*) from information_schema.columns where table_name = 'sugerir_mencoes' and column_name like '%mail%') = 0, 'sem e-mail');
  perform teste.voltar();


  -- ===== Push: texto sem conteúdo do post, respeita a preferência =====
  insert into public.push_assinatura (perfil_id, endpoint, p256dh, auth)
  values (bia, 'https://fcm.googleapis.com/fcm/send/bia-mencao-AAAAAAAAAAAAAAAAAAAAAAAA', 'B' || repeat('A', 86), repeat('A', 22));
  select id into v_notif from public.notificacao where tipo = 'mencao' and destinatario_id = bia and post_id = p1;
  update public.notificacao set criado_em = now() where id = v_notif;
  perform set_config('role', 'service_role', true);
  v_prep := public.push_preparar(v_notif);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_prep ->> 'corpo' = (select nome from public.perfil where id = ana) || ' marcou você em um post', 'texto do push');
  perform teste.ok(v_prep ->> 'url' = '/post/' || p1, 'url do push');
  perform teste.ok(position('volta' in v_prep::text) = 0, 'push não leva conteúdo do post');
  perform teste.como(bia);
  perform public.push_definir_preferencias(true, true, true, true, false);
  perform teste.ok((public.push_estado() ->> 'mencao')::boolean = false, 'preferência Menções desligada');
  perform teste.voltar();
  perform set_config('role', 'service_role', true);
  v_prep := public.push_preparar(v_notif);
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform teste.ok(v_prep is null, 'com Menções desligada, não há push (o sino continua)');

exception when others then raise;
end
$teste$;

select 'TESTES_OK';
rollback;
