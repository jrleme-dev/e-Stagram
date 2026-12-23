-- Testes SQL das exceções dos temas festivos (ticket 51b). Transação revertida; termina com TESTES_OK_REVERTIDO.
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

grant execute on all functions in schema teste to anon, authenticated;

do $teste$
declare
  v_adm uuid; v_ana uuid; v_sus uuid;
  v_hoje date := private.agenda_hoje();
  v_ano integer := extract(year from private.agenda_hoje())::integer;
  v_id uuid; v_j jsonb; v_aud integer;
begin
  v_adm := teste.membro('adm.fe@teste.invalid', 'adm.fe');
  v_ana := teste.membro('ana.fe@teste.invalid', 'ana.fe');
  v_sus := teste.membro('sus.fe@teste.invalid', 'sus.fe');
  update public.perfil set papel = 'admin' where id = v_adm;
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- ===== Tabelas fechadas: ninguém lê nem grava direto =====
  perform teste.como_anonimo();
  perform teste.erro('select * from public.festivo_extra', 'permission denied');
  perform teste.erro('select * from public.festivo_desligado', 'permission denied');
  perform teste.erro('select public.festivo_excecoes()', 'permission denied');
  perform teste.erro('select public.admin_festivo_desligar(''natal'', 2026, true)', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from public.festivo_extra', 'permission denied');
  perform teste.erro('insert into public.festivo_extra (nome, paleta, inicio, fim) values (''x'', ''natal'', current_date, current_date)', 'permission denied');
  perform teste.erro('insert into public.festivo_desligado (festa, ano) values (''natal'', 2026)', 'permission denied');
  perform teste.erro(format('select public.admin_festivo_desligar(''natal'', %s, true)', v_ano), 'sem_permissao');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''Aniversario'', null, ''natal'', %L, %L)', v_hoje + 1, v_hoje + 1), 'sem_permissao');
  perform teste.erro(format('select public.admin_festivo_extra_remover(%L)', gen_random_uuid()), 'sem_permissao');
  -- Membro comum lê as exceções (é o que o tema precisa).
  perform teste.ok(jsonb_typeof(public.festivo_excecoes() -> 'extras') = 'array', 'membro lê as exceções');
  perform teste.voltar();

  -- Membro suspenso não lê nada.
  perform teste.como(v_sus);
  perform teste.erro('select public.festivo_excecoes()', 'sem_permissao');
  perform teste.voltar();

  -- Admin sem 2FA (aal1) não escreve.
  perform teste.como(v_adm, 'aal1');
  perform teste.erro(format('select public.admin_festivo_desligar(''natal'', %s, true)', v_ano), 'sem_permissao');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''Aniversario'', null, ''natal'', %L, %L)', v_hoje + 1, v_hoje + 1), 'sem_permissao');
  perform teste.voltar();

  -- ===== Admin com 2FA =====
  perform teste.como(v_adm, 'aal2');
  select count(*) into v_aud from public.log_auditoria where ator = v_adm;

  -- Desligar e religar uma data padrão no ano.
  perform public.admin_festivo_desligar('natal', v_ano, true);
  perform public.admin_festivo_desligar('natal', v_ano, true);  -- repetir não falha
  perform teste.ok((public.festivo_excecoes() -> 'desligadas') ? ('natal:' || v_ano), 'natal desligado aparece nas exceções');
  perform public.admin_festivo_desligar('natal', v_ano, false);
  perform teste.ok(not ((public.festivo_excecoes() -> 'desligadas') ? ('natal:' || v_ano)), 'natal religado some das exceções');
  perform teste.erro(format('select public.admin_festivo_desligar(''halloween'', %s, true)', v_ano), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_desligar(''natal'', %s, true)', v_ano + 5), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_desligar(''natal'', %s, true)', v_ano - 1), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_desligar(%L, %s, true)', 'natal''; drop table public.perfil; --', v_ano), 'dados_invalidos');

  -- Criar extra: caminho feliz (com e sem saudação).
  v_id := public.admin_festivo_extra_criar('  Aniversário da empresa ', 'Parabéns, Grupo Criar!', 'criancas', v_hoje + 2, v_hoje + 3);
  perform teste.ok(v_id is not null, 'extra criado');
  v_j := public.festivo_excecoes();
  perform teste.ok(exists (select 1 from jsonb_array_elements(v_j -> 'extras') x
                            where x ->> 'id' = v_id::text and x ->> 'nome' = 'Aniversário da empresa' and x ->> 'paleta' = 'criancas'
                              and x ->> 'saudacao' = 'Parabéns, Grupo Criar!' and x ->> 'inicio' = (v_hoje + 2)::text), 'extra aparece nas exceções, com nome aparado');
  perform public.admin_festivo_extra_criar('Sem faixa fe', '   ', 'maes', v_hoje, v_hoje);
  perform teste.ok((select (x ->> 'saudacao') is null from jsonb_array_elements(public.festivo_excecoes() -> 'extras') x where x ->> 'nome' = 'Sem faixa fe'), 'saudação vazia vira nula (sem faixa)');

  -- Validações.
  perform teste.erro(format('select public.admin_festivo_extra_criar('''', null, ''natal'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(%L, null, ''natal'', %L, %L)', repeat('a', 41), v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', %L, ''natal'', %L, %L)', repeat('a', 61), v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''<b>x</b>'', null, ''natal'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', ''<script>alert(1)</script>'', ''natal'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', E''duas\nlinhas'', ''natal'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''vermelho'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''#ff0000'', %L, %L)', v_hoje, v_hoje), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''natal'', %L, %L)', v_hoje - 1, v_hoje), 'inicio_no_passado');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''natal'', %L, %L)', v_hoje + 3, v_hoje + 2), 'dados_invalidos');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''natal'', %L, %L)', v_hoje, v_hoje + 14), 'dados_invalidos');
  perform public.admin_festivo_extra_criar('Janela de 14 dias fe', null, 'natal', v_hoje, v_hoje + 13);
  perform teste.erro(format('select public.admin_festivo_extra_criar(''ok'', null, ''natal'', %L, %L)', v_hoje + 400, v_hoje + 400), 'dados_invalidos');
  perform teste.erro('select public.admin_festivo_extra_criar(null, null, ''natal'', current_date, current_date)', 'dados_invalidos');

  -- Remover.
  perform public.admin_festivo_extra_remover(v_id);
  perform teste.ok(not exists (select 1 from jsonb_array_elements(public.festivo_excecoes() -> 'extras') x where x ->> 'id' = v_id::text), 'extra removido some');
  perform teste.erro(format('select public.admin_festivo_extra_remover(%L)', v_id), 'nao_encontrado');

  -- Auditoria: cada ação administrativa deixou rastro.
  perform teste.ok((select count(*) from public.log_auditoria where ator = v_adm) - v_aud >= 6, 'ações do admin auditadas');
  perform teste.ok(exists (select 1 from public.log_auditoria where ator = v_adm and acao = 'festivo_desligado' and alvo_id = 'natal:' || v_ano), 'auditou o desligamento');
  perform teste.ok(exists (select 1 from public.log_auditoria where ator = v_adm and acao = 'festivo_extra_criado' and alvo_id = v_id::text), 'auditou a criação');
  perform teste.ok(exists (select 1 from public.log_auditoria where ator = v_adm and acao = 'festivo_extra_removido' and alvo_id = v_id::text), 'auditou a remoção');
  perform teste.voltar();

  -- Limite de extras (24 vigentes): completa direto na tabela (como dono) e tenta mais uma pela função.
  insert into public.festivo_extra (nome, paleta, inicio, fim, criado_por)
    select 'lote ' || g, 'natal', v_hoje + 5, v_hoje + 5, v_adm
      from generate_series(1, greatest(0, 24 - (select count(*) from public.festivo_extra e where e.fim >= v_hoje))::integer) g;
  perform teste.como(v_adm, 'aal2');
  perform teste.erro(format('select public.admin_festivo_extra_criar(''uma a mais'', null, ''natal'', %L, %L)', v_hoje + 6, v_hoje + 6), 'limite_extras');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
rollback;
