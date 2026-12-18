-- Testes SQL da fila de denúncias de mensagem para o admin (ticket 48e). Requer a migration 20261218180000 aplicada. Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode com o erro final em vez de rollback (ver CLAUDE.md). Não supõe tabelas vazias.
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


create function teste.seg(p_a uuid, p_b uuid) returns void language sql as $$
  insert into public.seguidor (seguidor_id, seguido_id) values (p_a, p_b) on conflict do nothing;
$$;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cai uuid; v_adm uuid; v_c uuid; v_m1 bigint; v_m2 bigint; v_d uuid; v_d2 uuid; v_j jsonb; v_n integer; r record;
begin
  v_ana := teste.membro('ana.t48e@teste.invalid', 'ana.t48e');
  v_bob := teste.membro('bob.t48e@teste.invalid', 'bob.t48e');
  v_cai := teste.membro('cai.t48e@teste.invalid', 'cai.t48e');
  v_adm := teste.membro('adm.t48e@teste.invalid', 'adm.t48e');
  update public.perfil set papel = 'admin' where id = v_adm;
  perform teste.seg(v_ana, v_bob); perform teste.seg(v_bob, v_ana);
  perform teste.seg(v_ana, v_cai); perform teste.seg(v_cai, v_ana);

  -- Bob ofende ana; ana denuncia (cria o recorte e a denúncia).
  perform teste.como(v_bob);
  v_c := public.iniciar_conversa(v_ana);
  perform public.enviar_mensagem(v_c, gen_random_uuid(), 'bom dia');
  v_m1 := public.enviar_mensagem(v_c, gen_random_uuid(), 'texto ofensivo secreto');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.denunciar_mensagem(v_m1, 'assedio', 'ofensa');
  perform teste.voltar();
  select id into v_d from public.denuncia where alvo_tipo = 'mensagem' and denunciante_id = v_ana and alvo_perfil_id = v_bob;
  perform teste.ok(v_d is not null, 'denúncia criada');

  -- 1) Só admin com 2FA: membro comum, anônimo e admin sem aal2 são barrados.
  perform teste.como(v_ana);
  perform teste.erro('select * from public.admin_listar_denuncias()', 'sem_permissao');
  perform teste.erro(format('select public.admin_ver_recorte_mensagem(%L)', v_d), 'sem_permissao');
  perform teste.voltar();
  perform teste.como_anonimo();
  perform teste.erro(format('select public.admin_ver_recorte_mensagem(%L)', v_d), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format('select public.admin_ver_recorte_mensagem(%L)', v_d), 'sem_permissao');
  perform teste.voltar();

  -- 2) A lista não vaza o conteúdo; a leitura do recorte é auditada e devolve as mensagens.
  perform teste.como(v_adm, 'aal2');
  select * into r from public.admin_listar_denuncias('aberta', null, null, 50) l where l.id = v_d;
  perform teste.ok(r.id is not null and r.tipo = 'mensagem' and r.trecho is null and r.removido = false, 'lista sem conteúdo, recorte vigente');
  perform teste.ok(not exists (select 1 from public.admin_listar_denuncias('aberta', null, null, 50) l
                                where l.id = v_d and (coalesce(l.trecho, '') || coalesce(l.detalhe, '')) ~ 'secreto'), 'lista não traz o texto da mensagem');
  v_j := public.admin_ver_recorte_mensagem(v_d);
  perform teste.ok(jsonb_array_length(v_j->'mensagens') = 2 and (v_j->>'denunciada')::bigint = v_m1, 'recorte com as 2 mensagens');
  perform teste.ok(position('texto ofensivo secreto' in v_j::text) > 0, 'admin vê o texto denunciado pela leitura auditada');
  perform teste.voltar();
  select count(*) into v_n from public.log_auditoria where acao = 'mensagem_recorte_visualizado_admin' and alvo_id = v_d::text and ator = v_adm;
  perform teste.ok(v_n = 1, 'leitura registrada na auditoria');
  perform teste.erro(format('select public.admin_ver_recorte_mensagem(%L)', gen_random_uuid()), 'recorte_indisponivel');
  perform teste.como(v_adm, 'aal2');
  perform teste.erro('select public.admin_ver_recorte_mensagem(null)', 'recorte_indisponivel');
  perform teste.voltar();

  -- 3) Procedente + remover conteúdo: a mensagem vira "apagada" para todos; o recorte fica (evidência).
  perform teste.como(v_adm, 'aal2');
  perform public.admin_resolver_denuncia(v_d, true, 'remover_conteudo', 'ofensa comprovada');
  perform teste.voltar();
  perform teste.ok((select removida_em is not null and texto is null from public.mensagem where id = v_m1), 'mensagem removida pela moderação');
  perform teste.ok(exists (select 1 from public.mensagem_recorte where mensagem_id = v_m1), 'recorte mantido quando procedente');
  perform teste.ok((select status::text from public.denuncia where id = v_d) = 'procedente', 'denúncia procedente');
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format('select public.admin_resolver_denuncia(%L, true, %L, %L)', v_d, 'nenhuma', 'de novo'), 'denuncia_nao_encontrada');
  perform teste.voltar();

  -- 4) Improcedente: apaga o recorte na hora; a lista passa a mostrar "removido" (sem conteúdo).
  perform teste.como(v_ana);
  v_c := public.iniciar_conversa(v_cai);
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), 'oi cai');
  perform teste.voltar();
  perform teste.como(v_cai);
  v_m2 := public.enviar_mensagem(v_c, gen_random_uuid(), 'resposta');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform public.denunciar_mensagem(v_m2, 'spam', null);
  perform teste.voltar();
  select id into v_d2 from public.denuncia where alvo_tipo = 'mensagem' and denunciante_id = v_ana and alvo_perfil_id = v_cai;
  perform teste.ok(v_d2 is not null, 'segunda denúncia criada');
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format('select public.admin_resolver_denuncia(%L, false, %L, %L)', v_d2, 'remover_conteudo', 'x motivo'), 'acao_invalida');
  perform public.admin_resolver_denuncia(v_d2, false, 'nenhuma', 'sem problema');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.mensagem_recorte where id = (select alvo_id from public.denuncia where id = v_d2)), 'recorte apagado na improcedente');
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format('select public.admin_ver_recorte_mensagem(%L)', v_d2), 'recorte_indisponivel');
  select * into r from public.admin_listar_denuncias('improcedente', null, null, 50) l where l.id = v_d2;
  perform teste.ok(r.removido = true and r.trecho is null, 'lista marca como sem conteúdo');
  perform teste.voltar();
  perform teste.ok(not exists (select 1 from public.mensagem where id = v_m2 and removida_em is not null), 'improcedente não apaga a mensagem');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
