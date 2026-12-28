-- Testes SQL do aviso da Agenda no feed (ticket 52). Transação revertida; termina com TESTES_OK_REVERTIDO.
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

-- Rascunho com um bloco e publicação, como o editor faria; devolve o resultado de agenda_publicar.
create function teste.publicar(p_tipo text, p_data date, p_titulo text, p_substituir boolean default false) returns jsonb language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.agenda_criar_rascunho(p_tipo, p_data, p_titulo);
  perform public.agenda_salvar_rascunho(v_id, jsonb_build_object(
    'titulo', coalesce(p_titulo, 'Agenda Diária'),
    'blocos', jsonb_build_array(jsonb_build_object('secao', case when p_tipo = 'especial' then 'corpo' else 'hoje' end, 'tipo', 'paragrafo', 'conteudo', jsonb_build_object('texto', 'Texto de teste.')))));
  return public.agenda_publicar(v_id, p_substituir);
end $$;

grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ed uuid; v_ana uuid; v_sus uuid;
  v_hoje date := private.agenda_hoje();
  v_futura date := teste.data_livre(0, 1);
  v_passada date := teste.data_livre(-28, -1);
  v_r jsonb; v_esp uuid; v_esp2 uuid; v_dia uuid; v_dia2 uuid; v_pas uuid;
  v_post uuid; v_post2 uuid; v_n integer;
  v_antes integer;
begin
  v_adm := teste.membro('adm.av@teste.invalid', 'adm.av');
  v_ed := teste.membro('ed.av@teste.invalid', 'ed.av');
  v_ana := teste.membro('ana.av@teste.invalid', 'ana.av');
  v_sus := teste.membro('sus.av@teste.invalid', 'sus.av');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;
  insert into public.seguidor (seguidor_id, seguido_id) values (v_ana, v_ed);
  perform teste.ok(v_passada is not null, 'há uma data passada livre para o teste');

  perform teste.como(v_adm, 'aal2');
  perform public.agenda_conceder_editor(v_ed);
  perform teste.voltar();

  -- ===== Anônimo e membro comum: nada de executar as auxiliares =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.feed_posts(''geral'')', 'permission denied');
  perform teste.erro(format($q$select private.agenda_aviso(%L, 'geral')$q$, gen_random_uuid()), 'permission denied');
  perform teste.erro(format($q$select private.agenda_criar_aviso(%L, 'diaria', current_date, 'x', %L)$q$, gen_random_uuid(), v_ed), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select private.agenda_criar_aviso(%L, 'diaria', current_date, 'x', %L)$q$, gen_random_uuid(), v_ana), 'permission denied');
  perform teste.erro(format($q$select public.agenda_publicar(%L, false)$q$, gen_random_uuid()), 'sem_permissao');
  perform teste.voltar();

  -- ===== Publicar uma Especial para hoje cria o aviso =====
  perform teste.como(v_ed);
  v_r := teste.publicar('especial', v_hoje, 'Especial de teste do aviso');
  v_esp := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  select id into v_post from public.post where agenda_id = v_esp;
  perform teste.ok(v_post is not null, 'a publicação criou o post de aviso');
  perform teste.ok((select autor_id = v_ed and texto = 'Agenda Especial: Especial de teste do aviso' from public.post where id = v_post), 'autor e texto fixos');
  perform teste.ok((select count(*) from public.post where agenda_id = v_esp) = 1, 'um aviso por edição');

  -- Quem lê: Geral e detalhe mostram; Seguindo e Perfil não.
  perform teste.como(v_ana);
  v_n := (select count(*) from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post);
  perform teste.ok(v_n = 1, 'Geral mostra o aviso');
  perform teste.ok((select (f.agenda ->> 'id')::uuid = v_esp and f.agenda ->> 'tipo' = 'especial' and f.agenda ->> 'data' = v_hoje::text and f.evento is null
                      from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post), 'dados do aviso no feed');
  perform teste.ok((select count(*) from public.feed_posts('seguindo', null, null, null, null, 50) f where f.id = v_post) = 0, 'Seguindo não mostra o aviso');
  perform teste.ok((select count(*) from public.feed_posts('perfil', v_ed, null, null, null, 50) f where f.id = v_post) = 0, 'Perfil não mostra o aviso');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_post, null, null, 5) f where f.id = v_post and f.agenda is not null) = 1, 'detalhe mostra o aviso');
  perform teste.ok(public.posts_novos('geral', now() - interval '1 hour') >= 1, 'conta como post novo no Geral');
  perform teste.voltar();

  -- Suspenso não vê nada.
  perform teste.como(v_sus);
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post) = 0, 'suspenso não vê o aviso');
  perform teste.voltar();

  -- ===== O aviso é do sistema: ninguém edita nem apaga =====
  perform teste.erro(format($q$update public.post set texto = 'outro' where id = %L$q$, v_post), 'post_de_agenda');
  perform teste.erro(format($q$update public.post set removido_em = now() where id = %L$q$, v_post), 'post_de_agenda');
  perform teste.erro(format($q$update public.post set agenda_id = null where id = %L$q$, v_post), 'post_de_agenda');
  perform teste.erro(format($q$update public.post set autor_id = %L where id = %L$q$, v_ana, v_post), 'post_de_agenda');
  perform teste.como(v_ed);
  perform teste.erro(format($q$select public.editar_post(%L, 'novo texto')$q$, v_post), 'post_de_agenda');
  perform teste.erro(format($q$select public.remover_post(%L)$q$, v_post), 'post_de_agenda');
  perform teste.voltar();
  -- Curtir e comentar continuam (os contadores não são campos protegidos).
  perform teste.como(v_ana);
  perform public.curtir(v_post);
  perform teste.ok((select curtidas from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post) = 1, 'curtida no aviso');
  perform teste.voltar();

  -- ===== Depois do dia da edição, o aviso sai do Geral e continua no detalhe =====
  -- Publicada hoje, mesmo com data de ontem, ainda aparece (ticket 66); some quando a última publicação/troca foi antes de hoje.
  update public.agenda_edicao set data = v_hoje - 1 where id = v_esp;
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post) = 1, 'data de ontem, mas publicada hoje: continua no Geral');
  perform teste.voltar();
  update public.agenda_edicao set atualizada_em = now() - interval '2 days' where id = v_esp;
  perform teste.como(v_ana);
  perform teste.ok((select count(*) from public.feed_posts('geral', null, null, null, null, 50) f where f.id = v_post) = 0, 'passada a data e o dia da publicação, sai do Geral');
  perform teste.ok((select count(*) from public.feed_posts('detalhe', null, v_post, null, null, 5) f where f.id = v_post) = 1, 'mas o detalhe continua');
  perform teste.ok(public.posts_novos('geral', now() - interval '1 hour') >= 0, 'contagem não quebra');
  perform teste.voltar();
  update public.agenda_edicao set data = v_hoje, atualizada_em = now() where id = v_esp;

  -- ===== Data passada (reposição retroativa) também vira aviso no Geral (ticket 66) =====
  perform teste.como(v_ed);
  v_r := teste.publicar('diaria', v_passada, null);
  v_pas := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post where agenda_id = v_pas) = 1, 'data passada: também gera o aviso');
  perform teste.como(v_ana);
  perform teste.ok((select (f.agenda ->> 'id')::uuid = v_pas from public.feed_posts('geral', null, null, null, null, 50) f
                     where (f.agenda ->> 'id')::uuid = v_pas), 'a retroativa aparece no Geral no dia da publicação');
  perform teste.voltar();
  -- No dia seguinte (simulado) sai do Geral; trocar o conteúdo a traz de volta, sem duplicar o aviso.
  update public.agenda_edicao set atualizada_em = now() - interval '2 days' where id = v_pas;
  perform teste.como(v_ana);
  perform teste.ok(not exists (select 1 from public.feed_posts('geral', null, null, null, null, 50) f where (f.agenda ->> 'id')::uuid = v_pas), 'dia seguinte: a retroativa sai do Geral');
  perform teste.voltar();
  perform teste.como(v_ed);
  v_r := teste.publicar('diaria', v_passada, null, true);
  perform teste.voltar();
  perform teste.ok((v_r ->> 'substituida')::boolean and (v_r ->> 'id')::uuid = v_pas, 'substituiu a retroativa');
  perform teste.ok((select count(*) from public.post where agenda_id = v_pas) = 1, 'substituir não duplica o aviso da retroativa');
  perform teste.como(v_ana);
  perform teste.ok(exists (select 1 from public.feed_posts('geral', null, null, null, null, 50) f where (f.agenda ->> 'id')::uuid = v_pas), 'a troca traz a retroativa de volta ao Geral');
  perform teste.voltar();

  -- ===== Diária de hoje ou amanhã (se houver data livre): cria; substituir não duplica =====
  if v_futura is not null then
    perform teste.como(v_ed);
    v_r := teste.publicar('diaria', v_futura, null);
    v_dia := (v_r ->> 'id')::uuid;
    perform teste.voltar();
    perform teste.ok((select texto = 'Agenda Diária de ' || to_char(v_futura, 'DD/MM/YYYY') from public.post where agenda_id = v_dia), 'texto da Diária');
    perform teste.como(v_ed);
    v_r := teste.publicar('diaria', v_futura, null, true);
    perform teste.voltar();
    perform teste.ok((v_r ->> 'substituida')::boolean and (v_r ->> 'id')::uuid = v_dia, 'substituiu a edição existente');
    perform teste.ok((select count(*) from public.post where agenda_id = v_dia) = 1, 'substituir não duplica o aviso');
    perform teste.como(v_ana);
    perform teste.ok((select (f.agenda ->> 'tipo') = 'diaria' from public.feed_posts('geral', null, null, null, null, 50) f
                       where (f.agenda ->> 'id')::uuid = v_dia), 'Diária no Geral');
    perform teste.voltar();
  end if;

  -- ===== Moderação remove só o aviso; excluir a edição leva o aviso junto =====
  perform teste.como(v_ed);
  v_r := teste.publicar('especial', v_hoje, 'Segunda Especial do teste');
  v_esp2 := (v_r ->> 'id')::uuid;
  perform teste.voltar();
  select id into v_post2 from public.post where agenda_id = v_esp2;
  perform teste.ok(v_post2 is not null, 'segundo aviso criado');

  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.admin_remover_post(%L, 'motivo de teste')$q$, v_post2), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format($q$select public.admin_remover_post(%L, 'motivo de teste')$q$, v_post2), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform public.admin_remover_post(v_post2, 'motivo de teste');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.post where id = v_post2), 'moderação apagou o aviso');
  perform teste.ok(exists (select 1 from public.agenda_edicao where id = v_esp2), 'a edição continua');
  perform teste.ok((select count(*) from public.log_auditoria where acao = 'post_removido_admin' and alvo_id = v_post2::text) = 1, 'auditoria da remoção');

  perform teste.como(v_ed);
  perform public.agenda_excluir(v_esp);
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.post where id = v_post), 'excluir a edição leva o aviso junto');
  perform teste.ok(not exists (select 1 from public.curtida where post_id = v_post), 'curtidas saem junto');

  -- ===== Publicar sem permissão não cria aviso =====
  v_antes := (select count(*) from public.post where agenda_id is not null and autor_id in (v_ana, v_sus));
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.agenda_criar_rascunho('especial', %L, 'Falso')$q$, v_hoje), 'sem_permissao');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.post where agenda_id is not null and autor_id in (v_ana, v_sus)) = v_antes, 'ninguém sem permissão cria aviso');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
