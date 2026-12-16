-- Testes SQL dos tickets de sugestão e problema (ticket 37). Transação revertida; imprime TESTES_OK.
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

do $teste$
declare v_adm uuid; v_ana uuid; v_bob uuid; v_sus uuid; v_t1 uuid; v_t2 uuid; v_n bigint; v_ts timestamptz; v_id uuid;
begin
  v_adm := teste.membro('adm.t@teste.invalid', 'adm.tk');
  update public.perfil set papel = 'admin' where id = v_adm;
  v_ana := teste.membro('ana.t@teste.invalid', 'ana.tk');
  v_bob := teste.membro('bob.t@teste.invalid', 'bob.tk');
  v_sus := teste.membro('sus.t@teste.invalid', 'sus.tk');
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Anônimo: nada.
  perform teste.como_anonimo();
  perform teste.erro($q$select public.abrir_ticket('bug', 'Titulo valido', 'Descricao valida aqui')$q$, 'permission denied');
  perform teste.erro('select * from public.meus_tickets()', 'permission denied');
  perform teste.erro('select * from public.admin_listar_tickets()', 'permission denied');
  perform teste.erro('select * from public.ticket', 'permission denied');
  perform teste.voltar();

  -- Membro: abre, validações, tabela fechada.
  perform teste.como(v_ana);
  v_t1 := public.abrir_ticket('sugestao', '  Modo   escuro  melhor ', E'Seria bom ter\nmais contraste', '/feed');
  perform teste.erro('select * from public.ticket', 'permission denied');
  perform teste.erro($q$insert into public.ticket (autor_id, tipo, titulo, descricao) values (auth.uid(), 'bug', 'abc', 'descricao longa aqui')$q$, 'permission denied');
  perform teste.erro($q$select public.abrir_ticket('bug', 'ab', 'Descricao valida aqui')$q$, 'texto_invalido');
  perform teste.erro($q$select public.abrir_ticket('bug', 'Titulo valido', 'curta')$q$, 'texto_invalido');
  perform teste.erro(format($q$select public.abrir_ticket('bug', 'Titulo valido', %L)$q$, 'texto com controle ' || chr(7) || ' aqui'), 'texto_invalido');
  perform teste.erro(format($q$select public.abrir_ticket('bug', 'Titulo valido', %L)$q$, repeat('x', 2001)), 'texto_invalido');
  perform teste.erro(format($q$select public.abrir_ticket('bug', %L, 'Descricao valida aqui')$q$, repeat('x', 101)), 'texto_invalido');
  perform teste.erro($q$select public.abrir_ticket(null, 'Titulo valido', 'Descricao valida aqui')$q$, 'ticket_invalido');
  v_t2 := public.abrir_ticket('bug', 'Erro ao publicar', 'Ao publicar com 4 imagens aparece erro', 'https://evil.example/x?token=1');
  perform teste.voltar();
  perform teste.ok((select titulo = 'Modo escuro melhor' and descricao like E'%\n%' and pagina = '/feed' and status = 'aberto' and tipo = 'sugestao' from public.ticket where id = v_t1), 'normaliza título, guarda página e começa aberto');
  perform teste.ok((select pagina is null from public.ticket where id = v_t2), 'página que não é caminho do app é descartada');

  -- Limite: 5 por hora (já abriu 2).
  perform teste.como(v_ana);
  perform public.abrir_ticket('bug', 'Terceiro', 'Descricao do terceiro ticket');
  perform public.abrir_ticket('bug', 'Quarto', 'Descricao do quarto ticket');
  perform public.abrir_ticket('bug', 'Quinto', 'Descricao do quinto ticket');
  perform teste.erro($q$select public.abrir_ticket('bug', 'Sexto', 'Descricao do sexto ticket')$q$, 'limite_tickets');
  perform teste.voltar();

  -- Sem IDOR: cada pessoa só vê os próprios.
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 0 from public.meus_tickets()), 'Bob não vê tickets da Ana');
  perform public.abrir_ticket('sugestao', 'Ideia do Bob', 'Descricao da ideia do Bob aqui');
  perform teste.ok((select count(*) = 1 from public.meus_tickets()), 'Bob vê só o dele');
  perform teste.erro($q$select * from public.admin_listar_tickets()$q$, 'sem_permissao');
  perform teste.erro(format($q$select public.admin_atualizar_ticket(%L, 'resolvido', 'x')$q$, v_t1), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.ok((select count(*) = 5 from public.meus_tickets()), 'Ana vê os 5 dela');
  perform teste.ok((select count(*) = 2 from public.meus_tickets(2)), 'limite do pedido respeitado');
  perform teste.voltar();

  -- Suspenso não abre nem lista.
  perform teste.como(v_sus);
  perform teste.erro($q$select public.abrir_ticket('bug', 'Titulo valido', 'Descricao valida aqui')$q$, 'sem_permissao');
  perform teste.erro('select * from public.meus_tickets()', 'sem_permissao');
  perform teste.voltar();

  -- Admin: sem 2FA recusa; com 2FA lista, filtra, pagina e atualiza com auditoria.
  perform teste.como(v_adm, 'aal1');
  perform teste.erro('select * from public.admin_listar_tickets()', 'sem_permissao');
  perform teste.erro(format($q$select public.admin_atualizar_ticket(%L, 'resolvido')$q$, v_t1), 'sem_permissao');
  perform teste.voltar();
  perform teste.como(v_adm, 'aal2');
  perform teste.ok((select count(*) = 5 from public.admin_listar_tickets(null, null, null, 100) where autor_usuario = 'ana.tk'), 'admin vê os da Ana com o @usuário');
  perform teste.ok((select count(*) = 1 from public.admin_listar_tickets(null, null, null, 100) where autor_usuario = 'bob.tk' and tipo = 'sugestao'), 'admin vê o do Bob');
  perform teste.ok((select count(*) = 2 from public.admin_listar_tickets(null, null, null, 2)), 'limite da página');
  select criado_em into v_ts from public.ticket where id = v_t1;
  perform public.admin_atualizar_ticket(v_t1, 'em_analise', 'Vamos olhar o contraste');
  perform public.admin_atualizar_ticket(v_t2, 'descartado');
  perform teste.erro($q$select public.admin_atualizar_ticket(gen_random_uuid(), 'resolvido')$q$, 'ticket_nao_encontrado');
  perform teste.erro(format($q$select public.admin_atualizar_ticket(%L, 'resolvido', %L)$q$, v_t1, repeat('n', 501)), 'texto_invalido');
  perform teste.ok((select count(*) = 1 from public.admin_listar_tickets('em_analise') where id = v_t1), 'filtro por situação');
  perform teste.voltar();
  perform teste.ok((select status = 'em_analise' and nota_admin = 'Vamos olhar o contraste' from public.ticket where id = v_t1), 'situação e nota gravadas');
  perform teste.ok((select status = 'descartado' and nota_admin is null from public.ticket where id = v_t2), 'sem nota, mantém vazia');
  select count(*) into v_n from public.log_auditoria where ator = v_adm and acao = 'ticket_atualizado' and alvo_tipo = 'ticket' and alvo_id in (v_t1::text, v_t2::text);
  perform teste.ok(v_n = 2, 'duas linhas de auditoria');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'ticket_atualizado' and alvo_id = v_t1::text and detalhes->>'de' = 'aberto' and detalhes->>'para' = 'em_analise'), 'auditoria guarda de/para');

  -- A pessoa vê a situação e a nota.
  perform teste.como(v_ana);
  perform teste.ok((select status = 'em_analise' and nota_admin = 'Vamos olhar o contraste' from public.meus_tickets(50) where id = v_t1), 'autora vê a resposta do admin');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
