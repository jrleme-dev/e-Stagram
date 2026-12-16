-- Testes SQL do 'silenciar remetente' (Instants). Transação revertida; imprime TESTES_OK.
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
    if position(p_esperado in sqlerrm) = 0 then
      raise exception 'FALHA: esperava erro "%" mas veio "%" em: %', p_esperado, sqlerrm, p_sql;
    end if;
    return;
  end;
  raise exception 'FALHA: esperava erro "%" mas não houve erro em: %', p_esperado, p_sql;
end $$;

create function teste.contar(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') t' into n;
  return n;
end $$;

create function teste.como(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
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

-- Simula o upload do Instant feito pela API de Storage (como superusuário).
create function teste.arquivo_instant(p_uid uuid, p_id uuid, p_tam bigint default 50000) returns text language plpgsql as $$
declare v_path text := p_uid::text || '/' || p_id::text || '.jpg';
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('instants', v_path, p_uid::text, jsonb_build_object('size', p_tam, 'mimetype', 'image/jpeg'));
  return v_path;
end $$;

-- Quantos objetos do balde "instants" com este nome o papel atual enxerga (RLS do Storage).
create function teste.enxerga(p_path text) returns bigint language sql stable as $$
  select count(*) from storage.objects where bucket_id = 'instants' and name = p_path;
$$;
grant execute on function teste.enxerga(text) to anon, authenticated;

do $teste$
declare
  v_ana uuid; v_bob uuid; v_cris uuid; v_dan uuid;
  v_ia uuid := gen_random_uuid(); v_ib uuid := gen_random_uuid(); v_ic uuid := gen_random_uuid();
  v_j jsonb;
begin
  v_ana := teste.membro('ana.s@teste.invalid', 'ana.sil');
  v_bob := teste.membro('bob.s@teste.invalid', 'bob.sil');
  v_cris := teste.membro('cris.s@teste.invalid', 'cris.sil');
  v_dan := teste.membro('dan.s@teste.invalid', 'dan.sil');
  -- Ana é mútua de Bob e de Cris.
  perform teste.como(v_ana); perform public.seguir(v_bob); perform public.seguir(v_cris); perform teste.voltar();
  perform teste.como(v_bob); perform public.seguir(v_ana); perform teste.voltar();
  perform teste.como(v_cris); perform public.seguir(v_ana); perform teste.voltar();

  -- ===== Acesso =====
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.silenciar_instants(%L)$q$, v_ana), 'permission denied');
  perform teste.erro($$select * from public.instants_silenciados()$$, 'permission denied');
  perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.erro($$select * from public.instant_silenciado$$, 'permission denied');
  perform teste.erro(format($q$insert into public.instant_silenciado (quem_id, silenciado_id) values (%L, %L)$q$, v_bob, v_ana), 'permission denied');
  perform teste.erro(format($q$select public.silenciar_instants(%L)$q$, v_bob), 'perfil_invalido');               -- a si mesmo
  perform teste.erro($$select public.silenciar_instants(gen_random_uuid())$$, 'perfil_invalido');                   -- inexistente
  perform teste.erro($$select public.silenciar_instants(null)$$, 'perfil_invalido');
  perform teste.voltar();

  -- ===== Pendente antes de silenciar =====
  perform teste.arquivo_instant(v_ana, v_ia);
  perform teste.como(v_ana); perform teste.ok(public.enviar_instant(v_ia, 'A') = 2, 'IA enviado a Bob e Cris'); perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 1, 'Bob vê IA');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and lida_em is null), 'Bob tem notificação');

  -- Bob silencia a Ana: o pendente some da caixa e a notificação não lida também.
  perform teste.como(v_bob);
  perform public.silenciar_instants(v_ana);
  perform public.silenciar_instants(v_ana);                                                                         -- idempotente
  perform teste.ok((select count(*) from public.instants_recebidos()) = 0, 'IA pendente some da caixa do Bob');
  perform teste.ok((select count(*) from public.instants_silenciados()) = 1, 'lista de silenciados tem 1');
  perform teste.ok(public.instants_silenciado_por_mim('ana.sil'), 'Bob silenciou Ana');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_ia), 'instant_indisponivel');
  perform teste.voltar();
  perform teste.ok((select count(*) = 0 from public.notificacao where destinatario_id = v_bob and tipo = 'instant'), 'notificação do Bob removida');
  perform teste.como(v_cris);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 1, 'Cris continua vendo IA');
  perform teste.ok(not public.instants_silenciado_por_mim('ana.sil'), 'Cris não silenciou');
  perform teste.voltar();

  -- ===== Novo envio com o Bob silenciando =====
  perform teste.arquivo_instant(v_ana, v_ib);
  perform teste.como(v_ana);
  perform teste.ok(public.enviar_instant(v_ib, 'B') = 2, 'a Ana continua vendo 2 destinatários (não sabe do silêncio)');
  perform teste.voltar();
  perform teste.ok((select count(*) = 0 from public.notificacao where destinatario_id = v_bob and tipo = 'instant'), 'sem notificação nova para o Bob');
  perform teste.ok((select qtd = 2 from public.notificacao where destinatario_id = v_cris and tipo = 'instant' and lida_em is null), 'Cris notificada (agrupada)');
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 0, 'Bob não vê IB');
  perform teste.erro(format($q$select public.abrir_instant(%L)$q$, v_ib), 'instant_indisponivel');
  perform teste.ok(teste.enxerga(v_ana::text || '/' || v_ib::text || '.jpg') = 0, 'Bob não lê o arquivo');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 2, 'Cris vê IA e IB');
  v_j := public.abrir_instant(v_ib);
  perform teste.ok(v_j ->> 'autor_usuario' = 'ana.sil', 'Cris abre IB');
  perform teste.voltar();

  -- A Ana vê o Bob como "ainda não viu", igual a quem não abriu.
  perform teste.como(v_ana);
  perform teste.ok((select vistos = 1 and destinatarios = 2 from public.instants_enviados() where id = v_ib), 'Ana: 1 de 2 viram');
  perform teste.ok((select visto_em is null and reacao is null from public.instant_destinatarios_do_autor(v_ib) where usuario = 'bob.sil'),
                   'Bob aparece como não visto');
  perform teste.ok((select count(*) from public.instants_silenciados()) = 0, 'a Ana não vê silenciados dos outros');
  perform teste.voltar();

  -- ===== Desilenciar: vale só para os próximos =====
  perform teste.como(v_bob); perform public.desilenciar_instants(v_ana);
  perform teste.ok((select count(*) from public.instants_silenciados()) = 0, 'lista vazia');
  perform teste.ok((select count(*) from public.instants_recebidos()) = 0, 'IA e IB seguem escondidos');
  perform teste.voltar();
  perform teste.arquivo_instant(v_ana, v_ic);
  perform teste.como(v_ana); perform public.enviar_instant(v_ic); perform teste.voltar();
  perform teste.como(v_bob);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 1, 'Bob volta a receber IC');
  perform teste.voltar();
  perform teste.ok((select count(*) = 1 from public.notificacao where destinatario_id = v_bob and tipo = 'instant' and lida_em is null), 'e a ser notificado');

  -- Quem não é mútuo continua fora (Dan não recebe nada).
  perform teste.como(v_dan);
  perform teste.ok((select count(*) from public.instants_recebidos()) = 0, 'Dan não recebe');
  perform teste.voltar();
end
$teste$;

select 'TESTES_OK' as resultado;
rollback;
