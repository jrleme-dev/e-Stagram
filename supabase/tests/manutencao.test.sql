-- Testes SQL do ticket 35 (interruptor de manutenção). Rode em transação revertida; imprime TESTES_OK.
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
declare v_adm uuid; v_ana uuid; v_n bigint;
begin
  v_adm := teste.membro('adm.m@teste.invalid', 'adm.man');
  update public.perfil set papel = 'admin' where id = v_adm;
  v_ana := teste.membro('ana.m@teste.invalid', 'ana.man');

  -- Estado inicial: desligada, e qualquer um (inclusive anônimo) consegue perguntar.
  perform teste.como_anonimo();
  perform teste.ok(public.status_manutencao() is false, 'anônimo lê o estado (desligada)');
  perform teste.erro('select * from public.manutencao_estado', 'permission denied');
  perform teste.erro($q$update public.manutencao_estado set ativa = true$q$, 'permission denied');
  perform teste.erro($q$select public.admin_definir_manutencao(true, 'tentativa anonima')$q$, 'permission denied');
  perform teste.erro('select * from public.admin_estado_manutencao()', 'permission denied');
  perform teste.voltar();

  -- Membro comum não liga nem vê o painel; a tabela segue fechada.
  perform teste.como(v_ana, 'aal2');
  perform teste.erro($q$select public.admin_definir_manutencao(true, 'sou membro comum')$q$, 'sem_permissao');
  perform teste.erro('select * from public.admin_estado_manutencao()', 'sem_permissao');
  perform teste.erro('select * from public.manutencao_estado', 'permission denied');
  perform teste.ok(public.status_manutencao() is false, 'membro lê o estado');
  perform teste.voltar();

  -- Administrador sem 2FA (aal1) também é recusado.
  perform teste.como(v_adm, 'aal1');
  perform teste.erro($q$select public.admin_definir_manutencao(true, 'sem segundo fator')$q$, 'sem_permissao');
  perform teste.voltar();

  -- Administrador com 2FA: motivo obrigatório, liga, não repete, desliga.
  perform teste.como(v_adm, 'aal2');
  perform teste.erro($q$select public.admin_definir_manutencao(true, '  ')$q$, 'motivo_invalido');
  perform teste.erro($q$select public.admin_definir_manutencao(true, 'ab')$q$, 'motivo_invalido');
  perform teste.erro($q$select public.admin_definir_manutencao(null, 'motivo valido')$q$, 'acao_invalida');
  perform public.admin_definir_manutencao(true, 'Aplicar migration de teste');
  perform teste.ok(public.status_manutencao() is true, 'ligada');
  perform teste.erro($q$select public.admin_definir_manutencao(true, 'ligar de novo')$q$, 'estado_invalido');
  perform teste.ok((select ativa and alterado_por_usuario = 'adm.man' from public.admin_estado_manutencao()), 'painel mostra quem alterou');
  perform teste.voltar();

  perform teste.como_anonimo();
  perform teste.ok(public.status_manutencao() is true, 'anônimo enxerga a manutenção ligada');
  perform teste.voltar();

  perform teste.como(v_adm, 'aal2');
  perform public.admin_definir_manutencao(false, 'Migration concluída');
  perform teste.ok(public.status_manutencao() is false, 'desligada');
  perform teste.voltar();

  -- Auditoria: as duas ações ficaram registradas, com motivo e sem dado pessoal.
  select count(*) into v_n from public.log_auditoria
   where ator = v_adm and acao in ('manutencao_ativada', 'manutencao_desativada') and alvo_id = 'manutencao';
  perform teste.ok(v_n = 2, 'duas linhas de auditoria');
  perform teste.ok(exists (select 1 from public.log_auditoria where acao = 'manutencao_ativada' and motivo = 'Aplicar migration de teste'), 'motivo auditado');
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
