-- Testes SQL do endereço do evento (ticket 54). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim: a migration 20261223150000_evento_endereco.sql e este arquivo juntos, na mesma transação, e depois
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
grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_org uuid; v_ana uuid;
  v_post uuid := gen_random_uuid(); v_post2 uuid := gen_random_uuid();
  v_ini timestamptz := date_trunc('minute', now()) + interval '5 days';
  v_ev uuid; v_ev2 uuid; v_j jsonb; v_n integer;
begin
  v_adm := teste.membro('adm.en@teste.invalid', 'adm.en');
  v_org := teste.membro('org.en@teste.invalid', 'org.en');
  v_ana := teste.membro('ana.en@teste.invalid', 'ana.en');
  update public.perfil set papel = 'admin' where id = v_adm;
  perform teste.como(v_adm, 'aal2');
  perform public.evento_conceder_organizador(v_org);
  perform teste.voltar();

  -- ===== Criação com endereço (e a mesma chamada de antes, sem endereço, continua valendo) =====
  perform teste.como(v_org);
  v_ev := (public.evento_criar(v_post, 'Festa com mapa', '', v_ini, null, false, 'Auditório 2', null, null, '  Av. Paulista, 1000 - Bela Vista, São Paulo - SP  ') ->> 'id')::uuid;
  v_ev2 := (public.evento_criar(v_post2, 'Festa sem mapa', '', v_ini, null, false, 'Sala 3', null) ->> 'id')::uuid;
  perform teste.voltar();

  -- ===== Leitura: o membro comum vê o endereço aparado; sem endereço vem nulo =====
  perform teste.como(v_ana);
  v_j := public.evento_obter(v_ev);
  perform teste.ok(v_j ->> 'endereco' = 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP', 'endereço aparado no detalhe');
  perform teste.ok((public.evento_obter(v_ev2) -> 'endereco') = 'null'::jsonb, 'sem endereço vem nulo');
  perform teste.ok((select endereco from public.evento where id = v_ev) like 'Av. Paulista%', 'coluna legível pelo membro (grant de coluna)');
  -- Escrever direto continua proibido.
  perform teste.erro(format($q$update public.evento set endereco = 'Rua Falsa, 123' where id = %L$q$, v_ev), 'permission denied');
  perform teste.voltar();

  -- ===== Validação =====
  perform teste.como(v_org);
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Auditório', null, null, 'Rua')$q$, gen_random_uuid(), v_ini), 'endereco_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Auditório', null, null, repeat('a', 201))$q$, gen_random_uuid(), v_ini), 'endereco_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Auditório', null, null, E'Rua A, 1\nRua B, 2')$q$, gen_random_uuid(), v_ini), 'endereco_invalido');
  perform teste.erro(format($q$select public.evento_criar(%L, 'Festa x', '', %L, null, false, 'Auditório', null, null, E'Rua A, 1\u202E')$q$, gen_random_uuid(), v_ini), 'endereco_invalido');
  perform teste.voltar();

  -- ===== Edição: null mantém (app antigo), texto troca, vazio remove; só quem gere edita =====
  perform teste.como(v_org);
  perform public.evento_editar(v_ev, 'Festa com mapa', '', v_ini, null, false, 'Auditório 2', null);
  perform teste.ok((select endereco from public.evento where id = v_ev) like 'Av. Paulista%', 'sem p_endereco o endereço é mantido');
  perform public.evento_editar(v_ev, 'Festa com mapa', '', v_ini, null, false, 'Auditório 2', null, null, false, 'Rua Augusta, 500 - Consolação, São Paulo');
  perform teste.ok((select endereco from public.evento where id = v_ev) like 'Rua Augusta%', 'endereço trocado');
  perform teste.erro(format($q$select public.evento_editar(%L, 'Festa com mapa', '', %L, null, false, 'Auditório 2', null, null, false, 'x')$q$, v_ev, v_ini), 'endereco_invalido');
  perform public.evento_editar(v_ev, 'Festa com mapa', '', v_ini, null, false, 'Auditório 2', null, null, false, '   ');
  perform teste.ok((select endereco from public.evento where id = v_ev) is null, 'texto vazio remove o endereço');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.evento_editar(%L, 'Hack', '', %L, null, false, 'Sala', null, null, false, 'Rua Falsa, 123')$q$, v_ev, v_ini), 'sem_permissao');
  perform teste.voltar();

  -- Trocar só o endereço não avisa quem marcou lembrete (mudança de local/data/link avisa) e fica na auditoria.
  perform teste.como(v_ana);
  perform public.evento_lembrar(v_ev, true, false);
  perform teste.voltar();
  perform teste.como(v_org);
  perform public.evento_editar(v_ev, 'Festa com mapa', '', v_ini, null, false, 'Auditório 2', null, null, false, 'Rua Oscar Freire, 10, São Paulo');
  perform teste.voltar();
  perform teste.ok((select mudanca_em from public.evento where id = v_ev) is null, 'só o endereço mudou: sem aviso de mudança');
  select count(*) into v_n from public.log_auditoria
    where acao = 'evento_editado' and alvo_id = v_ev::text and detalhes -> 'campos' ? 'endereco';
  perform teste.ok(v_n >= 1, 'auditoria registra o campo endereco');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
