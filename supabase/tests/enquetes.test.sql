-- Testes SQL de enquetes (ticket 43). Transação revertida; imprime TESTES_OK.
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
  v_ana uuid; v_bob uuid; v_cris uuid; v_sus uuid;
  v_p uuid := gen_random_uuid(); v_q uuid := gen_random_uuid(); v_x uuid := gen_random_uuid();
  v_o1 uuid; v_o2 uuid; v_o3 uuid; v_outra uuid; v_j jsonb; v_n bigint;
begin
  v_ana := teste.membro('ana.enq@teste.invalid', 'ana.enq');
  v_bob := teste.membro('bob.enq@teste.invalid', 'bob.enq');
  v_cris := teste.membro('cris.enq@teste.invalid', 'cris.enq');
  v_sus := teste.membro('sus.enq@teste.invalid', 'sus.enq');
  update public.perfil set status = 'suspenso' where id = v_sus;

  -- Anônimo e acesso direto: nada.
  perform teste.como_anonimo();
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'x', array['a','b'], 60)$q$, v_x), 'permission denied');
  perform teste.erro($q$select * from public.enquetes_dos_posts(array[gen_random_uuid()])$q$, 'permission denied');
  perform teste.erro($q$select public.votar_enquete(gen_random_uuid(), gen_random_uuid())$q$, 'permission denied');
  perform teste.voltar();
  perform teste.como(v_ana);
  perform teste.erro('select * from public.enquete', 'permission denied');
  perform teste.erro('select * from public.enquete_opcao', 'permission denied');
  perform teste.erro('select * from public.enquete_voto', 'permission denied');
  perform teste.erro('update public.enquete_opcao set votos = 999', 'permission denied');
  perform teste.erro('insert into public.enquete_voto(post_id, perfil_id, opcao_id) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid())', 'permission denied');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'x', array['a','b'], 60)$q$, v_x), 'sem_permissao');
  perform teste.voltar();

  -- Validações da criação; nenhuma deixa post para trás (atômico).
  perform teste.como(v_ana);
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['só uma'], 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['a','b','c','d','e'], 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['Sim','sim'], 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['Sim',%L], 60)$q$, v_x, repeat('x', 41)), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['Sim',E'li\nnha'], 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['Sim',''], 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', array['Sim','Não'], 61)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, 'Pergunta', null, 60)$q$, v_x), 'enquete_invalida');
  perform teste.erro(format($q$select public.publicar_post_com_enquete(%L, '', array['Sim','Não'], 60)$q$, v_x), 'post_vazio');
  perform teste.voltar();
  perform teste.ok((select count(*) = 0 from public.post where id = v_x), 'falhas não deixam post');
  perform teste.ok((select count(*) = 0 from public.enquete where post_id = v_x), 'falhas não deixam enquete');

  -- Criação válida (3 opções, 24 h).
  perform teste.como(v_ana);
  perform public.publicar_post_com_enquete(v_p, 'Qual dia para o happy hour?', array['Sexta', ' Quinta ', 'Sábado'], 1440);
  perform teste.voltar();
  select id into v_o1 from public.enquete_opcao where post_id = v_p and posicao = 1;
  select id into v_o2 from public.enquete_opcao where post_id = v_p and posicao = 2;
  select id into v_o3 from public.enquete_opcao where post_id = v_p and posicao = 3;
  perform teste.ok((select count(*) = 3 from public.enquete_opcao where post_id = v_p), '3 opções');
  perform teste.ok((select texto = 'Quinta' from public.enquete_opcao where id = v_o2), 'texto normalizado');
  perform teste.ok((select encerra_em between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute' from public.enquete where post_id = v_p), 'encerra em 24 h');

  -- Outra enquete (para opção de outro post).
  perform teste.como(v_ana);
  perform public.publicar_post_com_enquete(v_q, 'Outra', array['A','B'], 60);
  perform teste.voltar();
  select id into v_outra from public.enquete_opcao where post_id = v_q and posicao = 1;

  -- Antes de votar: o resultado fica oculto (votos null), o total aparece; o autor vê tudo.
  perform teste.como(v_bob);
  v_j := (select enquete from public.enquetes_dos_posts(array[v_p]));
  perform teste.ok(v_j -> 'opcoes' -> 0 -> 'votos' = 'null'::jsonb, 'antes de votar: votos ocultos');
  perform teste.ok((v_j ->> 'total')::int = 0 and (v_j ->> 'encerrada') = 'false' and v_j -> 'meu_voto' = 'null'::jsonb, 'estado inicial');
  perform teste.voltar();
  perform teste.como(v_ana);
  v_j := (select enquete from public.enquetes_dos_posts(array[v_p]));
  perform teste.ok((v_j -> 'opcoes' -> 0 ->> 'votos')::int = 0, 'autor vê os votos sem votar');
  perform teste.voltar();

  -- Votos.
  perform teste.como(v_bob);
  v_j := public.votar_enquete(v_p, v_o1);
  perform teste.ok((v_j ->> 'meu_voto')::uuid = v_o1 and (v_j -> 'opcoes' -> 0 ->> 'votos')::int = 1 and (v_j ->> 'total')::int = 1, 'Bob votou na 1');
  v_j := public.votar_enquete(v_p, v_o1);
  perform teste.ok((v_j ->> 'total')::int = 1, 'repetir o mesmo voto não conta de novo');
  perform teste.voltar();
  perform teste.como(v_cris);
  perform public.votar_enquete(v_p, v_o2);
  perform teste.voltar();
  perform teste.como(v_ana);
  v_j := public.votar_enquete(v_p, v_o1);
  perform teste.ok((v_j -> 'opcoes' -> 0 ->> 'votos')::int = 2 and (v_j -> 'opcoes' -> 1 ->> 'votos')::int = 1 and (v_j ->> 'total')::int = 3, 'contagem 2/1/0');
  perform teste.voltar();
  -- Trocar o voto move a contagem.
  perform teste.como(v_bob);
  v_j := public.votar_enquete(v_p, v_o3);
  perform teste.ok((v_j -> 'opcoes' -> 0 ->> 'votos')::int = 1 and (v_j -> 'opcoes' -> 2 ->> 'votos')::int = 1 and (v_j ->> 'total')::int = 3, 'troca de voto move a contagem');
  perform teste.voltar();
  perform teste.ok((select sum(votos) = 3 from public.enquete_opcao where post_id = v_p), 'soma dos contadores = 3');
  perform teste.ok((select count(*) = 3 from public.enquete_voto where post_id = v_p), '3 votos gravados, um por pessoa');
  -- Quem ainda não votou continua sem ver.
  perform teste.como(v_ana);
  perform teste.ok((select (enquete -> 'meu_voto') <> 'null'::jsonb from public.enquetes_dos_posts(array[v_p])), 'meu_voto aparece para quem votou');
  perform teste.voltar();

  -- Recusas.
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, v_p, v_outra), 'opcao_invalida');
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, gen_random_uuid(), v_o1), 'alvo_nao_encontrado');
  perform teste.erro(format($q$select public.votar_enquete(%L, null)$q$, v_p), 'pedido_invalido');
  perform teste.erro(format($q$select * from public.enquetes_dos_posts(array(select gen_random_uuid() from generate_series(1, 51)))$q$), 'pedido_invalido');
  perform teste.ok((select count(*) = 0 from public.enquetes_dos_posts(array[gen_random_uuid()])), 'post sem enquete não devolve linha');
  perform teste.voltar();
  perform teste.como(v_sus);
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, v_p, v_o1), 'sem_permissao');
  perform teste.erro(format($q$select * from public.enquetes_dos_posts(array[%L::uuid])$q$, v_p), 'sem_permissao');
  perform teste.voltar();

  -- Post removido some e não aceita voto.
  update public.post set removido_em = now() where id = v_p;
  perform teste.como(v_bob);
  perform teste.ok((select count(*) = 0 from public.enquetes_dos_posts(array[v_p])), 'post removido: sem enquete');
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, v_p, v_o1), 'alvo_nao_encontrado');
  perform teste.voltar();
  update public.post set removido_em = null where id = v_p;

  -- Encerrada: não aceita voto e mostra o resultado a todos (inclusive a quem não votou).
  update public.enquete set encerra_em = now() - interval '1 minute' where post_id = v_p;
  perform teste.como(v_bob);
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, v_p, v_o1), 'enquete_encerrada');
  perform teste.voltar();
  perform teste.como(v_cris);
  v_j := (select enquete from public.enquetes_dos_posts(array[v_p]));
  perform teste.ok((v_j ->> 'encerrada') = 'true' and (v_j -> 'opcoes' -> 0 ->> 'votos')::int = 1, 'encerrada mostra o resultado');
  perform teste.voltar();

  -- Limite de votos por minuto (60): estourar numa enquete aberta.
  update public.enquete set encerra_em = now() + interval '1 hour' where post_id = v_q;
  perform teste.como(v_cris);
  for v_n in 1..59 loop perform public.votar_enquete(v_q, v_outra); end loop;
  perform teste.erro(format($q$select public.votar_enquete(%L, %L)$q$, v_q, v_outra), 'limite_votos');
  perform teste.voltar();

  -- Excluir o post leva enquete, opções e votos junto.
  delete from public.post where id = v_p;
  perform teste.ok((select count(*) = 0 from public.enquete_opcao where post_id = v_p), 'cascata: opções');
  perform teste.ok((select count(*) = 0 from public.enquete_voto where post_id = v_p), 'cascata: votos');

  raise exception 'TESTES_OK_REVERTIDO';
end
$teste$;
