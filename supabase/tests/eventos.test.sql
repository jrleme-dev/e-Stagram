-- Testes SQL de Eventos (ticket 50a/50b). Transação revertida; termina com TESTES_OK_REVERTIDO.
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

-- Arquivo de capa "enviado" (o envio real é feito pelo cliente no balde posts).
create function teste.arquivo(p_path text) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata) values ('posts', p_path, split_part(p_path, '/', 1), '{"size":1000}');
end $$;

-- Evento direto no banco (para montar cenários de tempo); devolve o id.
create function teste.evento_direto(p_criador uuid, p_titulo text, p_inicio timestamptz, p_termina timestamptz) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.evento (titulo, inicio, termina_em, "local", criado_por, no_feed_ate, expira_em)
  values (p_titulo, p_inicio, p_termina, 'Sala de teste', p_criador, p_termina, p_termina) returning id into v_id;
  return v_id;
end $$;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_org uuid; v_org2 uuid; v_adm uuid; v_sus uuid; v_ext uuid; v_lim uuid;
  v_post uuid := gen_random_uuid(); v_post2 uuid := gen_random_uuid(); v_post3 uuid := gen_random_uuid();
  v_postx uuid := gen_random_uuid();
  v_ev uuid; v_ev2 uuid; v_ev3 uuid; v_ev4 uuid; v_evx uuid;
  v_r jsonb; v_j jsonb; v_n integer; v_s text; v_nt uuid;
  v_ini timestamptz := date_trunc('minute', now()) + interval '5 days';
  v_ini2 timestamptz := (((now() at time zone 'America/Sao_Paulo')::date + 3) + time '10:00') at time zone 'America/Sao_Paulo';
  v_capa jsonb;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  v_ana := teste.membro('ana.ev@teste.invalid', 'ana.ev');
  v_bob := teste.membro('bob.ev@teste.invalid', 'bob.ev');
  v_org := teste.membro('org.ev@teste.invalid', 'org.ev');
  v_org2 := teste.membro('org2.ev@teste.invalid', 'org2.ev');
  v_adm := teste.membro('adm.ev@teste.invalid', 'adm.ev');
  v_sus := teste.membro('sus.ev@teste.invalid', 'sus.ev');
  v_ext := teste.membro('ext.ev@teste.invalid', 'ext.ev');
  v_lim := teste.membro('lim.ev@teste.invalid', 'lim.ev');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- ===== Anônimo: nada executa nem lê =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.evento_listar()', 'permission denied');
  perform teste.erro(format($q$select public.evento_obter(%L)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.evento_lembrar(%L, true, false)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.evento_remover(%L, 'motivo teste')$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, v_ana), 'permission denied');
  perform teste.erro('select public.evento_sou_organizador()', 'permission denied');
  perform teste.erro('select * from public.evento', 'permission denied');
  perform teste.erro('select * from public.evento_lembrete', 'permission denied');
  perform teste.erro('select * from public.evento_aviso', 'permission denied');
  perform teste.erro('select * from public.evento_organizador', 'permission denied');
  perform teste.erro('select * from public.feed_posts(''geral'')', 'permission denied');
  perform teste.voltar();

  -- ===== Membro comum: lê, mas não cria; tabelas fechadas para escrita =====
  perform teste.como(v_ana);
  perform teste.ok(public.evento_sou_organizador() = false, 'membro comum não é organizador');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'sem_permissao');
  perform teste.erro(format($q$insert into public.evento (titulo, inicio, termina_em, "local", no_feed_ate, expira_em) values ('Falso', now(), now(), 'x', now(), now())$q$), 'permission denied');
  perform teste.erro('update public.evento set titulo = ''x''', 'permission denied');
  perform teste.erro('delete from public.evento', 'permission denied');
  perform teste.erro(format($q$insert into public.evento_lembrete (evento_id, perfil_id, na_vespera) values (%L, %L, true)$q$, gen_random_uuid(), v_ana), 'permission denied');
  perform teste.erro('select * from public.evento_aviso', 'permission denied');
  perform teste.erro('select * from public.evento_organizador', 'permission denied');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, v_ana), 'sem_permissao');
  perform teste.erro('select * from public.evento_listar_organizadores()', 'sem_permissao');
  perform teste.erro('select private.evento_disparar_avisos()', 'permission denied');
  perform teste.erro('select private.evento_limpar()', 'permission denied');
  perform teste.erro(format($q$select private.evento_travar_gestor(%L)$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select private.evento_gravar_capa(%L, '{}'::jsonb, %L)$q$, v_post, v_ana), 'permission denied');
  perform teste.erro('select * from public.evento_listar(''outra'')', 'aba_invalida');
  perform teste.voltar();

  -- ===== Admin: só concede com 2FA, só a membro ativo comum; não vira organizador sozinho =====
  perform teste.como(v_adm, 'aal2');
  perform teste.ok(public.evento_sou_organizador() = false, 'admin sem permissão avulsa não é organizador');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'sem_permissao');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, v_adm), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, v_sus), 'acao_nao_permitida');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, gen_random_uuid()), 'acao_nao_permitida');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.evento_conceder_organizador(%L)$q$, v_org), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.evento_conceder_organizador(v_org);
  perform public.evento_conceder_organizador(v_org);
  perform public.evento_conceder_organizador(v_org2);
  perform public.evento_conceder_organizador(v_ext);
  perform teste.ok((select count(*) from public.evento_listar_organizadores() where perfil_id = v_org) = 1, 'organizador listado uma vez');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_organizador_concedido' and alvo_id = v_org::text) = 1,
                   'auditoria da concessão (uma só, mesmo repetida)');

  -- ===== Organizador: validações do criar =====
  perform teste.como(v_org);
  perform teste.ok(public.evento_sou_organizador(), 'organizador reconhecido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'ab', '', %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'titulo_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, E'Festa\nfirma', '', %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'titulo_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'x', null)$q$, v_post, v_ini), 'local_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', repeat('a', 2001), %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'descricao_invalida');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', 'http://exemplo.com.br/x')$q$, v_post, v_ini), 'link_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', 'javascript:alert(1)')$q$, v_post, v_ini), 'link_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', 'https://login@evil.example.com/x')$q$, v_post, v_ini), 'link_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', 'https://exemplo.com.br/a b')$q$, v_post, v_ini), 'link_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null)$q$, v_post, now() - interval '2 days'), 'datas_invalidas');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, %L, false, 'Auditório', null)$q$, v_post, v_ini, v_ini - interval '1 hour'), 'datas_invalidas');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, %L, false, 'Auditório', null)$q$, v_post, v_ini, v_ini + interval '40 days'), 'datas_invalidas');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null)$q$, v_post, now() + interval '3 years'), 'datas_invalidas');
  -- capa: arquivo inexistente, de outra pessoa, de outro post e com extensão errada
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_org || '/' || v_post || '/0.webp', 'largura', 800, 'altura', 400)), 'capa_invalida');
  perform teste.voltar();
  perform teste.arquivo(v_org || '/' || v_post || '/0.webp');
  perform teste.arquivo(v_ana || '/' || v_post || '/0.webp');
  perform teste.arquivo(v_org || '/' || gen_random_uuid() || '/0.webp');
  perform teste.arquivo(v_org || '/' || v_post || '/0.png');
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_ana || '/' || v_post || '/0.webp', 'largura', 800, 'altura', 400)), 'capa_invalida');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_org || '/' || gen_random_uuid() || '/0.webp', 'largura', 800, 'altura', 400)), 'capa_invalida');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_org || '/' || v_post || '/0.png', 'largura', 800, 'altura', 400)), 'capa_invalida');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_org || '/' || v_post || '/../0.webp', 'largura', 800, 'altura', 400)), 'capa_invalida');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa da firma', '', %L, null, false, 'Auditório', null, %L)$q$,
    v_post, v_ini, jsonb_build_object('path', v_org || '/' || v_post || '/0.webp', 'largura', 9999, 'altura', 400)), 'capa_invalida');
  -- nada ficou gravado pelas tentativas que falharam
  perform teste.voltar();
  perform teste.ok((select count(*) from public.evento where criado_por = v_org) = 0, 'tentativas inválidas não gravam evento');
  perform teste.ok((select count(*) from public.post where autor_id = v_org) = 0, 'tentativas inválidas não gravam post');

  -- ===== Criar de verdade (com capa) =====
  perform teste.como(v_org);
  v_r := public.evento_criar(v_post, '  Festa da firma  ', E'Venha comemorar.\nHaverá bolo.', v_ini, v_ini + interval '3 hours', false, 'Auditório', 'https://exemplo.com.br/festa',
    jsonb_build_object('path', v_org || '/' || v_post || '/0.webp', 'largura', 800, 'altura', 400, 'alt', 'Cartaz'));
  v_ev := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  perform teste.ok((v_r ->> 'post_id')::uuid = v_post, 'devolve o id do post');
  perform teste.ok((select titulo from public.evento where id = v_ev) = 'Festa da firma', 'título normalizado');
  perform teste.ok((select termina_em from public.evento where id = v_ev) = v_ini + interval '3 hours', 'termina no fim informado');
  perform teste.ok((select expira_em from public.evento where id = v_ev) = v_ini + interval '3 hours' + interval '30 days', 'expira 30 dias depois do fim');
  perform teste.ok((select no_feed_ate from public.evento where id = v_ev) = v_ini + interval '3 hours', 'sai do feed quando termina');
  perform teste.ok((select evento_id from public.post where id = v_post) = v_ev, 'post ligado ao evento');
  perform teste.ok((select autor_id from public.post where id = v_post) = v_org, 'autor do post é o organizador');
  perform teste.ok((select texto from public.post where id = v_post) like 'Evento: Festa da firma · %Auditório', 'texto de reserva do post (app antigo)');
  perform teste.ok((select arquivo_path from public.post_imagem where post_id = v_post and posicao = 0) = v_org || '/' || v_post || '/0.webp', 'capa é a imagem do post');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_criado' and alvo_id = v_ev::text) = 1, 'auditoria da criação');
  -- mesmo id de post de novo: recusado
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Outra festa', '', %L, null, false, 'Auditório', null)$q$, v_post, v_ini), 'evento_invalido');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.evento where criado_por = v_org) = 1, 'repetir o post não duplica o evento');

  -- ===== Evento de dia inteiro (vários dias) =====
  perform teste.como(v_org);
  v_r := public.evento_criar(v_post2, 'Semana da Qualidade', '', ((v_hoje + 10)::timestamp + time '15:30') at time zone 'America/Sao_Paulo',
    ((v_hoje + 12)::timestamp + time '09:00') at time zone 'America/Sao_Paulo', true, 'Sede', null);
  v_ev2 := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  perform teste.ok((select inicio from public.evento where id = v_ev2) = (v_hoje + 10)::timestamp at time zone 'America/Sao_Paulo', 'dia inteiro começa à meia-noite');
  perform teste.ok((select termina_em from public.evento where id = v_ev2) = (v_hoje + 13)::timestamp at time zone 'America/Sao_Paulo', 'dia inteiro termina à meia-noite depois do último dia');
  -- sem fim: termina no início
  perform teste.como(v_org);
  v_r := public.evento_criar(v_post3, 'Reunião geral', '', v_ini2, null, false, 'Sala 2', null);
  v_ev3 := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  perform teste.ok((select termina_em from public.evento where id = v_ev3) = v_ini2 and (select fim from public.evento where id = v_ev3) is null, 'sem fim termina no início');

  -- ===== Leitura por membros: colunas públicas apenas =====
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.evento where id = v_ev) = 1, 'membro lê o evento');
  perform teste.erro('select criado_por from public.evento', 'permission denied');
  perform teste.erro('select cancelado_por from public.evento', 'permission denied');
  perform teste.erro('select mudanca_em from public.evento', 'permission denied');
  perform teste.erro('select total_lembretes from public.evento', 'permission denied');
  v_j := public.evento_obter(v_ev);
  perform teste.ok(v_j ->> 'titulo' = 'Festa da firma' and v_j ->> 'descricao' like 'Venha comemorar.%' and v_j ->> 'link' = 'https://exemplo.com.br/festa', 'detalhe completo');
  perform teste.ok((v_j ->> 'pode_gerir')::boolean = false, 'membro comum não gere');
  perform teste.ok((v_j -> 'capa' ->> 'alt') = 'Cartaz', 'detalhe traz a capa');
  perform teste.ok(v_j -> 'criado_por' ->> 'usuario' = 'org.ev', 'detalhe traz o organizador');
  perform teste.ok((v_j ->> 'total_lembretes')::integer = 0, 'ninguém marcou ainda');
  perform teste.erro(format($q$select public.evento_obter(%L)$q$, gen_random_uuid()), 'evento_nao_encontrado');
  perform teste.ok((select count(*) from public.evento_listar('proximos') where id in (v_ev, v_ev2, v_ev3)) = 3, 'lista os próximos');
  perform teste.ok((select count(*) from public.evento_listar('passados') where id in (v_ev, v_ev2, v_ev3)) = 0, 'não lista como passado');
  perform teste.ok((select capa_path from public.evento_listar('proximos') where id = v_ev) = v_org || '/' || v_post || '/0.webp', 'lista traz o caminho da capa');
  perform teste.ok((select min(id::text) is not null from public.evento_listar('proximos')), 'lista abre');
  -- Feed: aparece só no Geral (e no detalhe); nunca em Seguindo nem no perfil de quem criou
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) where id = v_post) = 1, 'post do evento no Geral');
  perform teste.ok((select (evento ->> 'titulo') from public.feed_posts('geral', null, null, null, null, 50) where id = v_post) = 'Festa da firma', 'cartão do evento vem no feed');
  perform teste.ok((select (evento -> 'meu_lembrete') = 'null'::jsonb from public.feed_posts('geral', null, null, null, null, 50) where id = v_post), 'sem lembrete ainda');
  perform teste.ok((select count(*) from public.feed_posts('seguindo', null, null, null, null, 50) where id = v_post) = 0, 'não aparece em Seguindo');
  perform teste.ok((select count(*) from public.feed_posts('perfil', v_org, null, null, null, 50) where id = v_post) = 0, 'não aparece no perfil');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_post) where id = v_post) = 1, 'abre no detalhe');
  perform teste.voltar();
  perform teste.como(v_org);
  perform teste.ok((select count(*) from public.feed_posts('seguindo', null, null, null, null, 50) where id = v_post) = 0, 'nem para o autor em Seguindo');
  perform teste.voltar();

  -- Suspenso não lê nem age
  perform teste.como(v_sus);
  perform teste.erro('select * from public.evento_listar()', 'sem_permissao');
  perform teste.erro(format($q$select public.evento_obter(%L)$q$, v_ev), 'sem_permissao');
  perform teste.erro(format($q$select public.evento_lembrar(%L, false, true)$q$, v_ev), 'sem_permissao');
  perform teste.ok((select count(*) from public.evento) = 0, 'suspenso não vê eventos');
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50)) = 0, 'suspenso não vê o feed');
  perform teste.voltar();

  -- ===== O post do evento só muda pelas funções de evento =====
  begin
    update public.post set texto = 'adulterado' where id = v_post;
    raise exception 'FALHA: o texto do post de evento foi alterado por fora';
  exception when others then
    if sqlerrm !~ 'post_de_evento' then raise; end if;
  end;
  begin
    update public.post set removido_em = now() where id = v_post;
    raise exception 'FALHA: o post de evento foi removido por fora';
  exception when others then
    if sqlerrm !~ 'post_de_evento' then raise; end if;
  end;
  update public.post set curtidas_total = curtidas_total + 1 where id = v_post;  -- contadores continuam livres para os gatilhos
  update public.post set curtidas_total = curtidas_total - 1 where id = v_post;
  if to_regprocedure('public.editar_post(uuid, text)') is not null then
    perform teste.como(v_org);
    perform teste.erro(format($q$select public.editar_post(%L, 'novo texto')$q$, v_post), 'post_de_evento');
    perform teste.erro(format($q$select public.remover_post(%L)$q$, v_post), 'post_de_evento');
    perform teste.voltar();
  end if;

  -- ===== Lembretes =====
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_lembrar(%L, true, false)$q$, gen_random_uuid()), 'evento_nao_encontrado');
  perform teste.erro(format($q$select public.evento_lembrar(%L, null, false)$q$, v_ev), 'lembrete_invalido');
  v_r := public.evento_lembrar(v_ev, true, true);
  perform teste.ok((v_r ->> 'total')::integer = 1 and (v_r ->> 'vespera')::boolean and (v_r ->> 'no_dia')::boolean, 'ana marca as duas opções');
  v_r := public.evento_lembrar(v_ev, true, false);
  perform teste.ok((v_r ->> 'total')::integer = 1, 'trocar opções não muda o total');
  perform teste.ok((select (evento -> 'meu_lembrete' ->> 'vespera')::boolean from public.feed_posts('geral', null, null, null, null, 50) where id = v_post), 'feed mostra meu lembrete');
  perform teste.ok((select count(*) from public.evento_meus_lembretes() where evento_id = v_ev) = 1, 'aparece em Meus lembretes');
  perform teste.voltar();
  perform teste.como(v_bob);
  v_r := public.evento_lembrar(v_ev, false, true);
  perform teste.ok((v_r ->> 'total')::integer = 2, 'segunda pessoa soma no total');
  -- cada um enxerga só o próprio lembrete (sem IDOR)
  perform teste.ok((select count(*) from public.evento_lembrete where evento_id = v_ev) = 1 and (select count(*) from public.evento_lembrete where perfil_id = v_ana) = 0,
                   'só o próprio lembrete é visível');
  perform teste.voltar();
  perform teste.como(v_ana);
  v_j := public.evento_obter(v_ev);
  perform teste.ok((v_j ->> 'total_lembretes')::integer = 2, 'total visível no detalhe');
  perform teste.ok((v_j -> 'meu_lembrete' ->> 'vespera')::boolean and not (v_j -> 'meu_lembrete' ->> 'no_dia')::boolean, 'meu lembrete no detalhe');
  v_r := public.evento_lembrar(v_ev, false, false);
  perform teste.ok((v_r ->> 'total')::integer = 1, 'remover meu lembrete diminui o total');
  perform teste.ok((select count(*) from public.evento_lembrete where evento_id = v_ev) = 0, 'a linha some quando as duas opções saem');
  v_r := public.evento_lembrar(v_ev, true, true);
  perform teste.voltar();

  -- Opção cujo horário já passou não liga (evento daqui a 6 horas: a véspera já passou; "no dia" ainda vale)
  v_evx := teste.evento_direto(v_org, 'Daqui a pouco', now() + interval '6 hours', now() + interval '6 hours');
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_lembrar(%L, true, false)$q$, v_evx), 'lembrete_passado');
  v_r := public.evento_lembrar(v_evx, false, true);
  perform teste.ok((v_r ->> 'total')::integer = 1, 'só "no dia" liga');
  perform teste.voltar();
  -- Evento encerrado e cancelado não aceitam lembrete
  v_ev4 := teste.evento_direto(v_org, 'Já acabou', now() - interval '3 days', now() - interval '3 days');
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_lembrar(%L, false, true)$q$, v_ev4), 'evento_encerrado');
  perform teste.voltar();

  -- ===== Limites =====
  perform teste.voltar();
  insert into public.evento (titulo, inicio, termina_em, "local", criado_por, no_feed_ate, expira_em)
  select 'Lote ' || g, now() + interval '2 days', now() + interval '2 days', 'xx', v_org2, now(), now() from generate_series(1, 10) g;
  perform teste.como(v_org2);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Mais um evento', '', %L, null, false, 'Sede', null)$q$, gen_random_uuid(), v_ini), 'limite_eventos');
  perform teste.voltar();
  insert into public.evento (titulo, inicio, termina_em, "local", criado_por, no_feed_ate, expira_em)
  select 'Lembrete ' || g, now() + interval '9 days', now() + interval '9 days', 'xx', v_org, now(), now() from generate_series(1, 200) g;
  insert into public.evento_lembrete (evento_id, perfil_id, no_dia)
  select e.id, v_lim, true from public.evento e where e.titulo like 'Lembrete %' and e.criado_por = v_org;
  perform teste.como(v_lim);
  perform teste.erro(format($q$select public.evento_lembrar(%L, false, true)$q$, v_ev), 'limite_lembretes');
  perform teste.voltar();
  delete from public.evento where titulo like 'Lembrete %' and criado_por = v_org;

  -- ===== Editar =====
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_editar(%L, 'Invasão', '', %L, null, false, 'Auditório', null)$q$, v_ev, v_ini), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.evento_editar(%L, 'Invasão', '', %L, null, false, 'Auditório', null)$q$, v_ev, v_ini), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_org2);
  perform teste.erro(format($q$select public.evento_editar(%L, 'Invasão', '', %L, null, false, 'Auditório', null)$q$, v_ev, v_ini), 'sem_permissao');
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, v_ev), 'sem_permissao');
  perform teste.voltar();
  -- título e descrição: não avisam ninguém
  perform teste.como(v_org);
  perform public.evento_editar(v_ev, 'Festa da firma 2027', 'Nova descrição.', v_ini, v_ini + interval '3 hours', false, 'Auditório', 'https://exemplo.com.br/festa');
  perform teste.voltar();
  perform teste.ok((select mudanca_em from public.evento where id = v_ev) is null, 'mudar título/descrição não marca aviso');
  perform teste.ok((select texto from public.post where id = v_post) like 'Evento: Festa da firma 2027 · %', 'o post acompanha o título');
  -- local: marca aviso
  perform teste.como(v_org);
  perform public.evento_editar(v_ev, 'Festa da firma 2027', 'Nova descrição.', v_ini, v_ini + interval '3 hours', false, 'Salão nobre', 'https://exemplo.com.br/festa');
  perform teste.voltar();
  perform teste.ok((select mudanca_em from public.evento where id = v_ev) is not null, 'mudar local marca aviso');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_editado' and alvo_id = v_ev::text) = 2, 'auditoria das edições');
  -- capa: trocar, remover; arquivo de outra pessoa é recusado
  perform teste.arquivo(v_org || '/' || v_post || '/1.webp');
  perform teste.arquivo(v_adm || '/' || v_post || '/2.jpg');
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_editar(%L, 'Festa da firma 2027', '', %L, null, false, 'Salão nobre', null, %L)$q$,
    v_ev, v_ini, jsonb_build_object('path', v_ana || '/' || v_post || '/0.webp', 'largura', 10, 'altura', 10)), 'capa_invalida');
  perform public.evento_editar(v_ev, 'Festa da firma 2027', 'Nova descrição.', v_ini, v_ini + interval '3 hours', false, 'Salão nobre', 'https://exemplo.com.br/festa',
    jsonb_build_object('path', v_org || '/' || v_post || '/1.webp', 'largura', 600, 'altura', 300));
  perform teste.voltar();
  perform teste.ok((select arquivo_path from public.post_imagem where post_id = v_post and posicao = 0) = v_org || '/' || v_post || '/1.webp', 'capa trocada');
  perform teste.como(v_adm, 'aal2');
  perform public.evento_editar(v_ev, 'Festa da firma 2027', 'Nova descrição.', v_ini, v_ini + interval '3 hours', false, 'Salão nobre', 'https://exemplo.com.br/festa',
    jsonb_build_object('path', v_adm || '/' || v_post || '/2.jpg', 'largura', 600, 'altura', 300));
  perform teste.voltar();
  perform teste.ok((select arquivo_path from public.post_imagem where post_id = v_post and posicao = 0) = v_adm || '/' || v_post || '/2.jpg', 'admin também troca a capa');
  perform teste.como(v_org);
  perform public.evento_editar(v_ev, 'Festa da firma 2027', 'Nova descrição.', v_ini, v_ini + interval '3 hours', false, 'Salão nobre', 'https://exemplo.com.br/festa', null, true);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post_imagem where post_id = v_post) = 0, 'capa removida');
  -- evento encerrado não edita
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_editar(%L, 'Já acabou', '', %L, null, false, 'Sede', null)$q$, v_ev4, now() + interval '1 day'), 'evento_encerrado');
  perform teste.voltar();

  -- ===== Disparo dos lembretes (relógio simulado) =====
  -- v_ev3 (sem fim, 3 dias à frente às 10h). Ana: véspera e no dia; Bob: só véspera; suspenso (inserido direto): nada.
  perform teste.como(v_ana);
  perform public.evento_lembrar(v_ev3, true, true);
  perform teste.voltar();
  perform teste.como(v_bob);
  perform public.evento_lembrar(v_ev3, true, false);
  perform teste.voltar();
  insert into public.evento_lembrete (evento_id, perfil_id, na_vespera, no_dia) values (v_ev3, v_sus, true, true);
  perform teste.ok((select total_lembretes from public.evento where id = v_ev3) = 3, 'total conta três pessoas');
  perform teste.ok(private.evento_instante(v_ini2, false, 'vespera') = (((v_ini2 at time zone 'America/Sao_Paulo')::date - 1) + time '17:00') at time zone 'America/Sao_Paulo', 'véspera às 17h');
  perform teste.ok(private.evento_instante(v_ini2, false, 'no_dia') = v_ini2 - interval '1 hour', 'no dia: 1 hora antes');
  perform teste.ok(extract(hour from private.evento_instante((v_hoje + 20)::timestamp at time zone 'America/Sao_Paulo', true, 'no_dia') at time zone 'America/Sao_Paulo') = 8, 'dia inteiro: 8h');
  -- antes da véspera: nada
  perform teste.ok(private.evento_disparar_avisos(private.evento_instante(v_ini2, false, 'vespera') - interval '1 minute') >= 0, 'disparo antes do horário roda');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3) = 0, 'antes da véspera ninguém é avisado');
  -- na véspera: Ana e Bob (o suspenso não)
  perform private.evento_disparar_avisos(private.evento_instante(v_ini2, false, 'vespera') + interval '2 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and tipo = 'evento') = 2, 'véspera: dois avisos');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and destinatario_id = v_sus) = 0, 'suspenso não é avisado');
  perform teste.ok((select texto from public.notificacao where evento_id = v_ev3 and destinatario_id = v_ana) = 'Amanhã às 10:00: «Reunião geral» · Sala 2', 'texto da véspera');
  -- idempotente
  perform private.evento_disparar_avisos(private.evento_instante(v_ini2, false, 'vespera') + interval '7 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and tipo = 'evento') = 2, 'o disparo não repete');
  -- atraso grande (mais de 2 horas): não manda lembrete velho
  perform teste.ok((select count(*) from public.evento_aviso where evento_id = v_ev3) = 2, 'avisos registrados');
  -- no dia: só Ana (a opção de Bob é a véspera)
  perform private.evento_disparar_avisos(v_ini2 - interval '1 hour' + interval '3 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and tipo = 'evento') = 3, 'no dia: um aviso a mais');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and destinatario_id = v_ana and texto like 'Hoje às 10:00: «Reunião geral»%') = 1, 'texto do dia');
  -- depois do evento: nada
  perform private.evento_disparar_avisos(v_ini2 + interval '1 hour');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and tipo = 'evento') = 3, 'evento terminado não avisa');
  -- cada pessoa só enxerga o seu aviso no sino
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.listar_notificacoes() where evento_id = v_ev3) = 1, 'Bob vê só o dele');
  perform teste.ok((select tipo::text from public.listar_notificacoes() where evento_id = v_ev3) = 'evento', 'tipo evento no sino');
  perform teste.voltar();

  -- ===== Aviso de mudança (máx. 1 a cada 30 min; só quem tem lembrete) =====
  perform teste.como(v_org);
  perform public.evento_editar(v_ev3, 'Reunião geral', '', v_ini2, null, false, 'Sala 5', null);
  perform teste.voltar();
  perform teste.ok((select mudanca_em from public.evento where id = v_ev3) is not null, 'mudança pendente');
  perform teste.ok(private.evento_disparar_avisos(now()) >= 0, 'disparo de mudança roda');
  v_n := (select count(*) from public.notificacao where evento_id = v_ev3 and texto like 'O evento «Reunião geral» mudou:%');
  perform teste.ok(v_n = 2, 'mudança avisa quem tem lembrete ativo (Ana e Bob; suspenso fica sem): ' || v_n);
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and texto like '%mudou:%Sala 5' and destinatario_id = v_sus) = 0, 'suspenso não recebe mudança');
  perform teste.ok((select mudanca_em from public.evento where id = v_ev3) is null, 'mudança consumida');
  -- segunda mudança em seguida fica retida até passar 30 minutos
  perform teste.como(v_org);
  perform public.evento_editar(v_ev3, 'Reunião geral', '', v_ini2, null, false, 'Sala 6', null);
  perform teste.voltar();
  perform private.evento_disparar_avisos(now() + interval '10 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and texto like '%mudou:%') = 2, 'dentro de 30 min não repete');
  perform teste.ok((select mudanca_em from public.evento where id = v_ev3) is not null, 'a mudança segue pendente');
  perform private.evento_disparar_avisos(now() + interval '31 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and texto like '%mudou:%') = 4, 'depois de 30 min sai um aviso só com o estado atual');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev3 and texto like '%Sala 6') = 2, 'o aviso traz o local novo');

  -- ===== Cancelar =====
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, v_ev3), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, v_ev), 'motivo_invalido');
  perform teste.voltar();
  perform teste.como(v_org);
  perform public.evento_cancelar(v_ev);                     -- criador cancela sem motivo
  perform teste.erro(format($q$select public.evento_cancelar(%L)$q$, v_ev), 'evento_cancelado');
  perform teste.erro(format($q$select public.evento_editar(%L, 'x y z', '', %L, null, false, 'Sede', null)$q$, v_ev, v_ini), 'evento_cancelado');
  perform teste.voltar();
  perform teste.ok((select estado from public.evento where id = v_ev) = 'cancelado', 'evento cancelado');
  perform teste.ok((select expira_em from public.evento where id = v_ev) <= now() + interval '7 days' + interval '1 minute', 'cancelado some em 7 dias');
  perform teste.ok((select no_feed_ate from public.evento where id = v_ev) <= now() + interval '7 days' + interval '1 minute', 'cancelado sai do feed em até 7 dias');
  perform teste.ok((select texto from public.post where id = v_post) like 'Evento cancelado: %', 'o post mostra cancelado');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev and texto like '%foi cancelado.') = 2, 'cancelamento avisa quem tem lembrete (Ana e Bob)');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev and destinatario_id = v_bob and texto like '%foi cancelado.') = 1, 'Bob recebe o cancelamento');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev and destinatario_id = v_ext and texto like '%foi cancelado.') = 0, 'quem não marcou lembrete não recebe');
  perform teste.ok((select mudanca_em from public.evento where id = v_ev) is null, 'cancelamento limpa mudança pendente');
  perform teste.como(v_ana);
  perform teste.ok((select (evento ->> 'estado') from public.feed_posts('geral', null, null, null, null, 50) where id = v_post) = 'cancelado', 'o feed mostra o card cancelado');
  perform teste.ok((select count(*) from public.evento_listar('passados') where id = v_ev) = 1 and (select count(*) from public.evento_listar('proximos') where id = v_ev) = 0, 'cancelado vai para Passados');
  perform teste.erro(format($q$select public.evento_lembrar(%L, false, true)$q$, v_ev), 'evento_cancelado');
  perform teste.voltar();
  -- disparo não manda lembrete de evento cancelado
  v_n := (select count(*) from public.notificacao where evento_id = v_ev);
  perform private.evento_disparar_avisos(v_ini - interval '30 minutes');
  perform teste.ok((select count(*) from public.notificacao where evento_id = v_ev) = v_n, 'cancelado não dispara lembrete');
  -- admin cancela evento de outra pessoa (com motivo, que vai para a auditoria)
  perform teste.como(v_adm, 'aal2');
  perform public.evento_cancelar(v_ev3, 'Sala indisponível');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_cancelado' and alvo_id = v_ev3::text and motivo = 'Sala indisponível') = 1, 'auditoria do cancelamento do admin');

  -- ===== Remover (só admin com 2FA e motivo) =====
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_remover(%L, 'motivo qualquer')$q$, v_ev2), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.evento_remover(%L, 'motivo qualquer')$q$, v_ev2), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format($q$select public.evento_remover(%L, '')$q$, v_ev2), 'motivo_invalido');
  perform teste.erro(format($q$select public.evento_remover(%L, 'motivo qualquer')$q$, gen_random_uuid()), 'evento_nao_encontrado');
  perform teste.voltar();
  -- curtida e comentário no post entram em cascata
  insert into public.curtida (post_id, perfil_id) values (v_post2, v_ana);
  insert into public.comentario (post_id, autor_id, texto) values (v_post2, v_ana, 'bom demais');
  perform teste.como(v_ana);
  perform public.evento_lembrar(v_ev2, true, false);
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.evento_remover(v_ev2, 'Conteúdo indevido');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.evento where id = v_ev2) = 0, 'evento removido');
  perform teste.ok((select count(*) from public.post where id = v_post2) = 0, 'post removido junto');
  perform teste.ok((select count(*) from public.curtida where post_id = v_post2) = 0 and (select count(*) from public.comentario where post_id = v_post2) = 0, 'curtidas e comentários saem junto');
  perform teste.ok((select count(*) from public.evento_lembrete where evento_id = v_ev2) = 0, 'lembretes saem junto');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_removido' and alvo_id = v_ev2::text and motivo = 'Conteúdo indevido') = 1, 'auditoria da remoção');
  perform teste.ok((select count(*) from public.notificacao where destinatario_id = v_org and tipo = 'moderacao' and texto like 'Um evento seu foi removido%Conteúdo indevido') = 1, 'o organizador é avisado');
  -- moderação pelo post do evento (denúncia do post) remove o evento inteiro
  v_evx := teste.evento_direto(v_org, 'Evento denunciado', now() + interval '4 days', now() + interval '4 days');
  insert into public.post (id, autor_id, texto, evento_id) values (v_postx, v_org, 'Evento: denunciado', v_evx);
  perform teste.ok(private.moderar_remover_post(v_postx, v_adm, 'Denúncia procedente') = true, 'moderação do post de evento funciona');
  perform teste.ok((select count(*) from public.evento where id = v_evx) = 0 and (select count(*) from public.post where id = v_postx) = 0, 'evento e post saem');
  perform teste.ok(private.moderar_remover_post(v_postx, v_adm, 'Denúncia procedente') = false, 'segunda vez não encontra');

  -- ===== Retenção: 30 dias depois do fim; cancelado, 7 dias depois do cancelamento =====
  v_ev := teste.evento_direto(v_org, 'Velho', now() - interval '32 days', now() - interval '31 days');
  v_ev2 := teste.evento_direto(v_org, 'Recente', now() - interval '29 days', now() - interval '29 days');
  v_ev3 := teste.evento_direto(v_org, 'Cancelado antigo', now() + interval '3 days', now() + interval '3 days');
  update public.evento set estado = 'cancelado', cancelado_em = now() - interval '8 days' where id = v_ev3;
  v_ev4 := teste.evento_direto(v_org, 'Cancelado recente', now() + interval '3 days', now() + interval '3 days');
  update public.evento set estado = 'cancelado', cancelado_em = now() - interval '6 days' where id = v_ev4;
  insert into public.post (autor_id, texto, evento_id) values (v_org, 'Evento: velho', v_ev);
  perform private.evento_limpar();
  perform teste.ok((select count(*) from public.evento where id in (v_ev, v_ev3)) = 0, 'vencidos foram apagados de verdade');
  perform teste.ok((select count(*) from public.evento where id in (v_ev2, v_ev4)) = 2, 'os dentro do prazo ficam');
  perform teste.ok((select count(*) from public.post where evento_id = v_ev) = 0, 'o post do vencido saiu junto');
  -- evento terminado fora do feed, mas ainda aberto no detalhe
  v_ev := teste.evento_direto(v_org, 'Terminou ontem', now() - interval '2 days', now() - interval '1 day');
  insert into public.post (id, autor_id, texto, evento_id) values (v_postx, v_org, 'Evento: terminou', v_ev);
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) where id = v_postx) = 0, 'terminado sai do Geral');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_postx) where id = v_postx) = 1, 'mas abre pelo link');
  perform teste.ok((select count(*) from public.evento_listar('passados') where id = v_ev) = 1, 'aparece em Passados');
  perform teste.ok(public.evento_obter(v_ev) ->> 'titulo' = 'Terminou ontem', 'detalhe do terminado abre');
  perform teste.voltar();

  -- ===== Anonimizar: some lembrete e permissão =====
  perform teste.como(v_ext);
  perform teste.ok(public.evento_sou_organizador(), 'ext era organizador');
  perform teste.voltar();
  v_ev := teste.evento_direto(v_org, 'Futuro', now() + interval '8 days', now() + interval '8 days');
  perform teste.como(v_ext);
  perform public.evento_lembrar(v_ev, true, true);
  perform teste.voltar();
  perform teste.ok((select total_lembretes from public.evento where id = v_ev) = 1, 'total antes de anonimizar');
  update public.perfil set anonimizado_em = now() where id = v_ext;
  perform teste.ok((select count(*) from public.evento_lembrete where perfil_id = v_ext) = 0, 'lembretes apagados');
  perform teste.ok((select count(*) from public.evento_organizador where perfil_id = v_ext) = 0, 'permissão apagada');
  perform teste.ok((select total_lembretes from public.evento where id = v_ev) = 0, 'total volta a zero');

  -- ===== Revogar: quem perdeu a permissão continua gerindo o que criou, mas não cria =====
  perform teste.como(v_adm, 'aal2');
  perform public.evento_revogar_organizador(v_org2);
  perform public.evento_revogar_organizador(v_org2);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'evento_organizador_revogado' and alvo_id = v_org2::text) = 1, 'auditoria da revogação (uma só)');
  v_ev4 := (select id from public.evento where titulo = 'Lote 1' and criado_por = v_org2);
  perform teste.como(v_org2);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Sem permissão', '', %L, null, false, 'Sede', null)$q$, gen_random_uuid(), v_ini), 'sem_permissao');
  perform public.evento_editar(v_ev4, 'Lote um', '', now() + interval '2 days', null, false, 'Sede', null);
  perform teste.voltar();

  -- ===== Preferência de push e preparo do envio =====
  perform teste.como(v_ana);
  v_j := public.push_estado();
  perform teste.ok((v_j ->> 'evento')::boolean is true, 'lembretes de eventos vêm ligados por padrão');
  perform teste.erro('select public.push_definir_preferencias(true, true, true, true, true, true, null)', 'preferencia_invalida');
  perform public.push_definir_preferencias(true, true, true, true, true, true, false);
  perform teste.ok((public.push_estado() ->> 'evento')::boolean is false and (public.push_estado() ->> 'mensagem')::boolean is true, 'desligar eventos não mexe nas outras');
  perform public.push_definir_preferencias(true, true, true, true, true, true, true);
  perform teste.voltar();
  insert into public.notificacao (destinatario_id, tipo, texto, evento_id)
  values (v_ana, 'evento', 'Hoje às 10:00: «Reunião geral» · Sala 2', v_ev) returning id into v_nt;
  -- sem aparelho cadastrado: nada a enviar
  perform teste.ok(public.push_preparar(v_nt) is null, 'sem aparelho, sem push');
  insert into public.push_assinatura (perfil_id, endpoint, p256dh, auth)
  values (v_ana, 'https://fcm.googleapis.com/fcm/send/' || repeat('a', 60), repeat('B', 87), repeat('c', 22));
  v_j := public.push_preparar(v_nt);
  perform teste.ok(v_j is not null and v_j ->> 'url' = '/eventos/' || v_ev and v_j ->> 'tag' = 'evento:' || v_ev
                   and v_j ->> 'corpo' like 'Hoje às 10:00%', 'push do lembrete aponta para o evento');
  update public.push_preferencia set evento = false where perfil_id = v_ana;
  perform teste.ok(public.push_preparar(v_nt) is null, 'preferência desligada: sem push');
  update public.push_preferencia set evento = true where perfil_id = v_ana;
  -- aviso de evento sem texto ou sem evento nunca vira push; 'moderacao' sem autor continua sem push
  update public.notificacao set evento_id = null where id = v_nt;
  perform teste.ok(public.push_preparar(v_nt) is null, 'aviso sem evento não vira push');
  insert into public.notificacao (destinatario_id, tipo, texto) values (v_ana, 'moderacao', 'Aviso') returning id into v_nt;
  perform teste.ok(public.push_preparar(v_nt) is null, 'moderação sem autor continua sem push');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
