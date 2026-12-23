-- Testes SQL: convite por link, sem e-mail (ticket 56). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: a migration 20261223170000_convite_por_link.sql e este arquivo juntos, na mesma transação, e depois
-- confira que não sobrou schema teste, usuário nem convite de teste. Não supõe tabelas vazias: usa só os ids criados aqui.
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
-- Simula o cadastro pelo Auth: o gatilho de auth.users é a barreira.
create function teste.cadastrar(p_token text, p_email text, p_usuario text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data) values (v_id, p_email, jsonb_build_object(
    'convite', p_token, 'usuario', p_usuario, 'nome', initcap(p_usuario), 'termo_uso', '2026-12-15', 'aviso_privacidade', '2026-12-15'));
  return v_id;
end $$;
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ana uuid; v_novo uuid; v_novo2 uuid;
  v_c jsonb; v_c2 jsonb; v_c3 jsonb; v_tok text; v_j jsonb; v_n integer;
begin
  v_adm := teste.membro('adm.cl@teste.invalid', 'adm.cl');
  v_ana := teste.membro('ana.cl@teste.invalid', 'ana.cl');
  update public.perfil set papel = 'admin' where id = v_adm;

  -- ===== Só admin com 2FA cria; anônimo e membro comum não =====
  perform teste.como_anonimo();
  perform teste.erro('select public.criar_convite()', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select public.criar_convite()', 'sem_permissao');
  perform teste.erro('select * from public.listar_convites()', 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal1');
  perform teste.erro('select public.criar_convite()', 'sem_permissao');
  perform teste.voltar();

  -- ===== Convite por link: sem e-mail =====
  perform teste.como(v_adm, 'aal2');
  v_c := public.criar_convite();
  v_tok := v_c ->> 'token';
  perform teste.ok(v_tok is not null and char_length(v_tok) >= 20, 'token devolvido');
  perform teste.ok((select email from public.listar_convites() where id = (v_c ->> 'id')::uuid) is null, 'convite por link não tem e-mail');
  perform teste.ok((select estado from public.listar_convites() where id = (v_c ->> 'id')::uuid) = 'aberto', 'aberto');
  -- E-mail vazio equivale a sem e-mail; formato inválido continua barrado.
  perform public.criar_convite('   ');
  perform teste.erro($q$select public.criar_convite('nao-e-email')$q$, 'email_invalido');
  perform teste.voltar();
  perform teste.ok((select (detalhes ->> 'por_link')::boolean from public.log_auditoria
                     where acao = 'convite_criado' and alvo_id = v_c ->> 'id') = true, 'auditoria marca por_link');

  -- pre_cadastro (anônimo) aceita o token e devolve e-mail nulo; token errado dá a mesma resposta neutra.
  perform teste.como_anonimo();
  v_j := public.pre_cadastro(v_tok);
  perform teste.ok((v_j ->> 'valido')::boolean = true and v_j -> 'email' = 'null'::jsonb, 'pre_cadastro de link: válido e sem e-mail');
  perform teste.ok(public.pre_cadastro('token-que-nao-existe-0123456789') = jsonb_build_object('valido', false), 'token errado: resposta neutra');
  perform teste.voltar();

  -- ===== Cadastro com o e-mail digitado pela pessoa =====
  perform teste.erro(format($q$select teste.cadastrar(%L, 'sem-arroba', 'novo.link')$q$, v_tok), 'email_invalido');
  v_novo := teste.cadastrar(v_tok, '  Novo.Link@Teste.Invalid ', 'novo.link');
  perform teste.ok(exists (select 1 from public.perfil where id = v_novo and usuario = 'novo.link'), 'perfil criado');
  perform teste.ok((select email::text from public.convite where id = (v_c ->> 'id')::uuid) = 'novo.link@teste.invalid', 'convite guarda o e-mail de quem usou (normalizado)');
  perform teste.ok((select usado_por from public.convite where id = (v_c ->> 'id')::uuid) = v_novo, 'usado_por');
  perform teste.como(v_adm, 'aal2');
  perform teste.ok((select estado from public.listar_convites() where id = (v_c ->> 'id')::uuid) = 'usado', 'estado usado');
  perform teste.ok((select email from public.listar_convites() where id = (v_c ->> 'id')::uuid) = 'novo.link@teste.invalid', 'admin vê o e-mail de quem usou');
  perform teste.voltar();
  -- Uso único: o mesmo link não serve de novo, com qualquer e-mail.
  perform teste.erro(format($q$select teste.cadastrar(%L, 'outro@teste.invalid', 'outro.link')$q$, v_tok), 'convite_invalido');
  perform teste.como_anonimo();
  perform teste.ok((public.pre_cadastro(v_tok) ->> 'valido')::boolean = false, 'link usado deixa de valer');
  perform teste.voltar();

  -- ===== Expirado e revogado =====
  perform teste.como(v_adm, 'aal2');
  v_c2 := public.criar_convite();
  v_c3 := public.criar_convite();
  perform teste.voltar();
  update public.convite set expira_em = now() - interval '1 minute' where id = (v_c2 ->> 'id')::uuid;
  perform teste.erro(format($q$select teste.cadastrar(%L, 'exp@teste.invalid', 'exp.link')$q$, v_c2 ->> 'token'), 'convite_invalido');
  perform teste.como(v_adm, 'aal2');
  perform public.revogar_convite((v_c3 ->> 'id')::uuid);
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar(%L, 'rev@teste.invalid', 'rev.link')$q$, v_c3 ->> 'token'), 'convite_invalido');

  -- ===== @usuario reservado e cargo/setor seguem no convite por link =====
  perform teste.como(v_adm, 'aal2');
  v_c := public.criar_convite(null, 'Analista', 'TI', 'reservado.link');
  perform teste.erro($q$select public.criar_convite(null, null, null, 'reservado.link')$q$, 'usuario_indisponivel');
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar(%L, 'res@teste.invalid', 'outro.nome')$q$, 'token-sem-relacao-com-o-convite-0123'), 'convite_invalido');
  v_novo2 := teste.cadastrar(v_c ->> 'token', 'res@teste.invalid', 'reservado.link');
  perform teste.ok((select cargo from public.perfil where id = v_novo2) = 'Analista' and (select setor from public.perfil where id = v_novo2) = 'TI', 'cargo e setor do convite vão para o perfil');

  -- ===== Convite preso a e-mail continua exigindo o mesmo e-mail =====
  perform teste.como(v_adm, 'aal2');
  v_c := public.criar_convite('amarrado@teste.invalid');
  perform teste.voltar();
  perform teste.erro(format($q$select teste.cadastrar(%L, 'intruso@teste.invalid', 'intruso.cl')$q$, v_c ->> 'token'), 'convite_invalido');
  perform teste.ok(teste.cadastrar(v_c ->> 'token', 'Amarrado@Teste.Invalid', 'amarrado.cl') is not null, 'convite com e-mail aceita o e-mail certo');

  -- ===== Reemitir convite por link (revogado/expirado) gera outro link por link =====
  perform teste.como(v_adm, 'aal2');
  v_c := public.criar_convite();
  v_c2 := public.reemitir_convite((v_c ->> 'id')::uuid);
  perform teste.ok(v_c2 ->> 'token' is not null and v_c2 ->> 'token' <> v_c ->> 'token', 'reemitir devolve novo token');
  perform teste.voltar();
  perform teste.ok((select revogado_em from public.convite where id = (v_c ->> 'id')::uuid) is not null, 'o anterior foi revogado');

  -- ===== Membro comum não lê a tabela convite nem o hash =====
  perform teste.como(v_ana);
  perform teste.erro('select * from public.convite', 'permission denied');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
