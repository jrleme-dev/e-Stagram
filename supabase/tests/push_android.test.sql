-- Testes SQL do push no Android (ticket 45). Transação revertida; termina com TESTES_OK_REVERTIDO.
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
declare
  v_ana uuid; v_bob uuid; v_sus uuid; v_n bigint; v_j jsonb; v_nt uuid;
  t1 text := repeat('a', 90) || ':1'; t2 text := repeat('b', 90) || ':2'; t3 text := repeat('c', 90) || ':3';
  ts text[];
  v_id uuid;
begin
  v_ana := teste.membro('ana.pa@teste.invalid', 'ana.pa');
  v_bob := teste.membro('bob.pa@teste.invalid', 'bob.pa');
  v_sus := teste.membro('sus.pa@teste.invalid', 'sus.pa');
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Anônimo e acesso direto: nada.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.push_android_registrar(%L)$q$, t1), 'permission denied');
  perform teste.erro(format($q$select public.push_android_remover(%L)$q$, t1), 'permission denied');
  perform teste.voltar();

  perform teste.como(v_ana);
  perform teste.erro('select * from public.push_aparelho', 'permission denied');
  perform teste.erro(format($q$insert into public.push_aparelho (perfil_id, token) values (%L, %L)$q$, v_ana, t2), 'permission denied');
  -- Funções de envio são só do servidor.
  perform teste.erro(format($q$select public.push_resultado_android(array[gen_random_uuid()], '{}', '{}')$q$), 'permission denied');
  perform teste.erro(format($q$select public.push_preparar(gen_random_uuid())$q$), 'permission denied');

  -- Suspenso e token malformado.
  perform teste.como(v_sus);
  perform teste.erro(format($q$select public.push_android_registrar(%L)$q$, t1), 'sem_permissao');
  perform teste.como(v_ana);
  perform teste.erro($q$select public.push_android_registrar('curto')$q$, 'token_invalido');
  perform teste.erro(format($q$select public.push_android_registrar(%L)$q$, repeat('x', 79)), 'token_invalido');
  perform teste.erro(format($q$select public.push_android_registrar(%L)$q$, repeat('x', 85) || '/../'), 'token_invalido');
  perform teste.erro($q$select public.push_android_registrar(null)$q$, 'token_invalido');

  -- Registro e troca de dono do aparelho.
  perform public.push_android_registrar(t1);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_aparelho where perfil_id = v_ana and token = t1) = 1, 'ana registrou o token');
  perform teste.ok(exists (select 1 from public.push_preferencia where perfil_id = v_ana), 'preferências criadas junto');
  perform teste.como(v_bob);
  perform public.push_android_registrar(t1);
  perform teste.voltar();
  perform teste.ok((select perfil_id from public.push_aparelho where token = t1) = v_bob, 'o aparelho passou para quem entrou nele');
  perform teste.ok((select count(*) from public.push_aparelho where token = t1) = 1, 'sem token duplicado');

  -- Quem não é dono não remove.
  perform teste.como(v_ana);
  perform public.push_android_remover(t1);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_aparelho where token = t1) = 1, 'ana não remove o aparelho do bob');
  perform teste.como(v_bob);
  perform public.push_android_remover(t1);
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_aparelho where token = t1) = 0, 'bob remove o próprio');

  -- No máximo 5 aparelhos por pessoa.
  perform teste.como(v_ana);
  for i in 1..6 loop
    perform public.push_android_registrar(repeat('d', 90) || ':' || i);
  end loop;
  perform teste.voltar();
  perform teste.ok((select count(*) from public.push_aparelho where perfil_id = v_ana) = 5, 'teto de 5 aparelhos');
  delete from public.push_aparelho where perfil_id = v_ana;

  -- Preparar envio: a notificação do bob para a ana chega ao aparelho dela, sem conteúdo.
  perform teste.como(v_ana);
  perform public.push_android_registrar(t2);
  perform teste.voltar();
  insert into public.notificacao (destinatario_id, tipo, ator_id) values (v_ana, 'seguidor', v_bob) returning id into v_nt;
  v_j := public.push_preparar(v_nt);
  perform teste.ok(v_j is not null, 'há o que enviar');
  perform teste.ok(jsonb_array_length(v_j -> 'android') = 1 and v_j -> 'android' -> 0 ->> 'token' = t2, 'o aparelho Android da ana está na lista');
  perform teste.ok(jsonb_array_length(v_j -> 'assinaturas') = 0, 'sem aparelho web');
  perform teste.ok((v_j ->> 'corpo') = 'Bob.pa começou a seguir você' or (v_j ->> 'corpo') like '%começou a seguir você', 'corpo só diz quem fez o quê');
  perform teste.ok((v_j ->> 'url') = '/u/bob.pa', 'caminho interno do perfil');

  -- Preferência desligada: nada é enviado.
  update public.push_preferencia set seguidor = false where perfil_id = v_ana;
  perform teste.ok(public.push_preparar(v_nt) is null, 'preferência desligada não envia');
  update public.push_preferencia set seguidor = true where perfil_id = v_ana;

  -- Sem aparelho de nenhum tipo: nada.
  delete from public.push_aparelho where perfil_id = v_ana;
  perform teste.ok(public.push_preparar(v_nt) is null, 'sem aparelho não envia');

  -- Resultado do envio: sucesso zera, falha conta e na 5ª apaga, "gone" apaga na hora.
  insert into public.push_aparelho (perfil_id, token) values (v_ana, t3) returning id into v_id;
  perform public.push_resultado_android(array[v_id], '{}', '{}');
  perform teste.ok((select ultimo_envio_em is not null and falhas = 0 from public.push_aparelho where id = v_id), 'sucesso registrado');
  for i in 1..4 loop perform public.push_resultado_android('{}', array[v_id], '{}'); end loop;
  perform teste.ok((select falhas from public.push_aparelho where id = v_id) = 4, 'quatro falhas contadas');
  perform public.push_resultado_android('{}', array[v_id], '{}');
  perform teste.ok(not exists (select 1 from public.push_aparelho where id = v_id), 'na quinta falha o aparelho sai');
  insert into public.push_aparelho (perfil_id, token) values (v_ana, t3) returning id into v_id;
  perform public.push_resultado_android('{}', '{}', array[v_id]);
  perform teste.ok(not exists (select 1 from public.push_aparelho where id = v_id), 'aparelho desinstalado sai na hora');

  -- Conta apagada leva os aparelhos junto (cascata).
  insert into public.push_aparelho (perfil_id, token) values (v_bob, t1);
  delete from auth.users where id = v_bob;
  perform teste.ok(not exists (select 1 from public.push_aparelho where token = t1), 'exclusão da conta apaga o aparelho');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
