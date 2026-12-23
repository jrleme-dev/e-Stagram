-- Testes SQL do boletim de novidades (ticket 53). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim (a migration e o teste juntos, na mesma transação) e depois confira que não sobrou schema teste,
-- usuário nem convite de teste. Não supõe tabelas vazias: as asserções usam só os ids criados aqui.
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
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ana uuid; v_sus uuid; v_novo uuid;
  b1 uuid; b2 uuid; b3 uuid; v_j jsonb;
begin
  v_adm := teste.membro('adm.bo@teste.invalid', 'adm.bo');
  v_ana := teste.membro('ana.bo@teste.invalid', 'ana.bo');
  v_sus := teste.membro('sus.bo@teste.invalid', 'sus.bo');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;
  -- Os três já existiam quando os boletins forem publicados.
  update public.perfil set criado_em = now() - interval '1 day' where id in (v_adm, v_ana, v_sus);

  -- ===== Validação dos itens (como dono do banco) =====
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', 'x', '[]')$q$, 'check');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', 'x', '[{"titulo":"a","texto":"<b>x</b>","publico":"todos"}]')$q$, 'check');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', 'x', '[{"titulo":"a","texto":"b","publico":"outro"}]')$q$, 'check');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', 'x', '[{"titulo":"a","texto":"b"}]')$q$, 'check');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', 'x', '{"titulo":"a"}')$q$, 'check');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('t-x', repeat('a', 81), '[{"titulo":"a","texto":"b","publico":"todos"}]')$q$, 'check');

  insert into public.boletim_novidade (versao, titulo, resumo, itens, publicado_em) values
    ('teste-1', 'Boletim um', 'primeiro', '[{"titulo":"Para todos","texto":"Novidade geral","publico":"todos"}]', now() - interval '2 hours') returning id into b1;
  insert into public.boletim_novidade (versao, titulo, itens, publicado_em) values
    ('teste-2', 'Boletim dois', '[{"titulo":"Geral","texto":"Texto geral","publico":"todos"},{"titulo":"Só admin","texto":"Texto da administração","publico":"admin"}]', now() - interval '1 hour') returning id into b2;
  insert into public.boletim_novidade (versao, titulo, itens, publicado_em) values
    ('teste-3', 'Só administração', '[{"titulo":"Admin","texto":"Só quem administra","publico":"admin"}]', now()) returning id into b3;
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('teste-1', 'dup', '[{"titulo":"a","texto":"b","publico":"todos"}]')$q$, 'duplicate|unique');

  -- ===== Tabelas fechadas =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.boletim_novidade', 'permission denied');
  perform teste.erro('select * from public.boletim_lido', 'permission denied');
  perform teste.erro('select public.boletim_pendente()', 'permission denied');
  perform teste.erro(format('select public.boletim_marcar_lido(%L)', b1), 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from public.boletim_novidade', 'permission denied');
  perform teste.erro('select * from public.boletim_lido', 'permission denied');
  perform teste.erro($q$insert into public.boletim_novidade (versao, titulo, itens) values ('hack', 'x', '[{"titulo":"a","texto":"b","publico":"todos"}]')$q$, 'permission denied');
  perform teste.erro(format('insert into public.boletim_lido (perfil_id, boletim_id) values (%L, %L)', v_adm, b1), 'permission denied');
  perform teste.voltar();

  -- ===== Membro comum: o boletim mais novo COM itens para ela (o 3 é só admin, então vem o 2, sem o item de admin) =====
  perform teste.como(v_ana);
  v_j := public.boletim_pendente();
  perform teste.ok(v_j ->> 'id' = b2::text, 'membro vê o boletim 2 (o 3 não tem item para ela)');
  perform teste.ok(jsonb_array_length(v_j -> 'itens') = 1 and v_j #>> '{itens,0,titulo}' = 'Geral', 'item de admin não vaza para membro');
  perform teste.ok(v_j ->> 'nome' = 'Ana.bo', 'personalizado com o nome');
  perform teste.ok(position('Texto da administração' in v_j::text) = 0, 'texto de admin ausente na resposta do membro');
  -- Ler o 2 marca também o 1 (mais antigo); depois não há nada (o 3 não é dela).
  perform public.boletim_marcar_lido(b2);
  perform teste.ok(public.boletim_pendente() is null, 'depois de ler, nada pendente');
  perform teste.erro(format('select public.boletim_marcar_lido(%L)', gen_random_uuid()), 'nao_encontrado');
  perform teste.voltar();

  -- ===== Admin vê o 3 primeiro (mais novo), depois o 2 com o item de admin =====
  perform teste.como(v_adm);
  v_j := public.boletim_pendente();
  perform teste.ok(v_j ->> 'id' = b3::text and jsonb_array_length(v_j -> 'itens') = 1, 'admin vê o boletim 3');
  perform public.boletim_marcar_lido(b3);
  perform teste.ok(public.boletim_pendente() is null, 'admin leu tudo (o 3 é o mais novo e marca os anteriores)');
  perform teste.voltar();
  -- A leitura de uma pessoa não afeta a outra.
  perform teste.como(v_ana);
  perform teste.ok(public.boletim_pendente() is null, 'leitura da Ana segue registrada');
  perform teste.voltar();
  perform teste.ok((select count(*) from public.boletim_lido where perfil_id = v_adm) = 3, 'admin: 3 leituras');
  perform teste.ok((select count(*) from public.boletim_lido where perfil_id = v_ana) = 2, 'Ana: 2 leituras (o 3 não foi marcado para ela)');

  -- ===== Suspenso não lê nem marca =====
  perform teste.como(v_sus);
  perform teste.erro('select public.boletim_pendente()', 'sem_permissao');
  perform teste.erro(format('select public.boletim_marcar_lido(%L)', b1), 'sem_permissao');
  perform teste.voltar();

  -- ===== Quem entrou depois não vê boletins antigos =====
  v_novo := teste.membro('novo.bo@teste.invalid', 'novo.bo');
  update public.perfil set criado_em = now() + interval '1 hour' where id = v_novo;
  perform teste.como(v_novo);
  perform teste.ok(public.boletim_pendente() is null, 'membro novo não vê boletim anterior à sua entrada');
  perform teste.voltar();

  -- ===== Excluir o perfil limpa as leituras =====
  delete from auth.users where id = v_ana;
  perform teste.ok((select count(*) from public.boletim_lido where perfil_id = v_ana) = 0, 'leituras somem com o perfil');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
