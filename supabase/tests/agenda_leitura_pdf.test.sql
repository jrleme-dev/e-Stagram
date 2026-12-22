-- Testes SQL da leitura do PDF (ticket 49b). Transação revertida; termina com TESTES_OK_REVERTIDO.
-- Na produção, rode só assim e confira depois que não sobrou schema teste, usuário nem convite de teste.
-- Não supõe tabelas vazias: filtra pelos ids criados aqui.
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

do $teste$
declare
  v_ed uuid; v_membro uuid; v_adm uuid; v_sus uuid; v_n integer; v_i integer;
begin
  v_ed := teste.membro('leitura-ed@teste.invalid', 'leitura_ed');
  v_membro := teste.membro('leitura-mem@teste.invalid', 'leitura_mem');
  v_adm := teste.membro('leitura-adm@teste.invalid', 'leitura_adm');
  v_sus := teste.membro('leitura-sus@teste.invalid', 'leitura_sus');
  update public.perfil set papel = 'admin' where id = v_adm;
  insert into public.agenda_editor (perfil_id, concedido_por) values (v_ed, v_adm);

  -- Anônimo não executa.
  perform teste.como_anonimo();
  perform teste.erro($q$select public.agenda_reservar_leitura_pdf(1000)$q$, 'permission denied|sem_permissao');
  perform teste.voltar();

  -- Membro comum não lê PDF.
  perform teste.como(v_membro);
  perform teste.erro($q$select public.agenda_reservar_leitura_pdf(1000)$q$, 'sem_permissao');
  perform teste.voltar();

  -- Editor: 10 por hora; a 11ª falha. Cada leitura aceita vai para a auditoria só com o tamanho.
  perform teste.como(v_ed);
  for v_i in 1..10 loop
    perform public.agenda_reservar_leitura_pdf(2000000);
  end loop;
  perform teste.erro($q$select public.agenda_reservar_leitura_pdf(1000)$q$, 'limite_acoes');
  perform teste.voltar();
  select count(*) into v_n from public.log_auditoria where acao = 'agenda_pdf_lido' and ator = v_ed;
  perform teste.ok(v_n = 10, 'dez leituras auditadas (a recusada não entra)');
  perform teste.ok(not exists (select 1 from public.log_auditoria where acao = 'agenda_pdf_lido' and ator = v_ed and detalhes ? 'nome'),
                   'auditoria sem nome de arquivo');
  perform teste.ok((select detalhes->>'bytes' from public.log_auditoria where acao = 'agenda_pdf_lido' and ator = v_ed limit 1) = '2000000',
                   'auditoria guarda só o tamanho');

  -- O limite é por pessoa: o admin segue podendo (aal2).
  perform teste.como(v_adm, 'aal2');
  perform public.agenda_reservar_leitura_pdf(500);
  -- Tamanho absurdo é truncado no registro.
  perform public.agenda_reservar_leitura_pdf(2000000000);
  perform teste.voltar();
  perform teste.ok((select max((detalhes->>'bytes')::bigint) from public.log_auditoria where acao = 'agenda_pdf_lido' and ator = v_adm) = 10485760,
                   'tamanho limitado no registro');

  -- Suspenso perde a permissão.
  insert into public.agenda_editor (perfil_id, concedido_por) values (v_sus, v_adm);
  update public.perfil set status = 'suspenso' where id = v_sus;
  perform teste.como(v_sus);
  perform teste.erro($q$select public.agenda_reservar_leitura_pdf(1000)$q$, 'sem_permissao');
  perform teste.voltar();

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
