-- Ticket 55: todo membro ativo pode criar eventos (antes só quem o admin concedia como "organizador").
-- Membro comum: 1 evento por dia (24 h, contando os cancelados) e no máximo 2 eventos ativos ao mesmo tempo.
-- Organizador (concedido pelo admin) e administrador mantêm o teto de antes: 10 por dia, sem teto de ativos.
-- O cliente nunca decide: quem pode e quantos continuam sendo conferidos aqui, dentro da função. Sem manutenção obrigatória
-- (só a regra de permissão muda; nenhuma tabela nova; assinaturas das funções públicas intactas).

create or replace function private.evento_pode_criar() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.membro_ativo());
$$;

create or replace function public.evento_criar(
  p_post uuid, p_titulo text, p_descricao text, p_inicio timestamptz, p_fim timestamptz,
  p_dia_inteiro boolean, p_local text, p_link text, p_capa jsonb default null, p_endereco text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record; d record; v_id uuid; v_amplo boolean;
begin
  perform private.evento_exigir_organizador();
  if p_post is null then raise exception 'evento_invalido'; end if;
  if not private.consumir_limite('evento_criar', 20, 3600) then raise exception 'limite_acoes'; end if;
  -- Serializa por pessoa para os tetos não serem furados por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('evento:' || v_uid::text, 0));
  v_amplo := exists (select 1 from public.evento_organizador o where o.perfil_id = v_uid)
          or exists (select 1 from public.perfil p where p.id = v_uid and p.papel = 'admin');
  if (select count(*) from public.evento where criado_por = v_uid and criado_em > now() - interval '1 day')
       >= (case when v_amplo then 10 else 1 end) then
    raise exception 'limite_eventos';
  end if;
  if not v_amplo and (select count(*) from public.evento
                      where criado_por = v_uid and estado = 'ativo' and termina_em > now()) >= 2 then
    raise exception 'limite_eventos_ativos';
  end if;
  select * into c from private.evento_campos(p_titulo, p_descricao, p_local, p_link, p_endereco);
  select * into d from private.evento_normalizar(p_inicio, p_fim, p_dia_inteiro);
  if d.o_termina <= now() then raise exception 'datas_invalidas'; end if;

  insert into public.evento (titulo, descricao, inicio, fim, dia_inteiro, termina_em, "local", endereco, link, criado_por, no_feed_ate, expira_em)
  values (c.o_titulo, c.o_descricao, d.o_inicio, d.o_fim, p_dia_inteiro, d.o_termina, c.o_local, c.o_endereco, c.o_link, v_uid, d.o_termina, d.o_termina)
  returning id into v_id;

  begin
    insert into public.post (id, autor_id, texto, evento_id)
    values (p_post, v_uid, private.evento_texto_post(c.o_titulo, d.o_inicio, p_dia_inteiro, c.o_local, 'ativo'), v_id);
  exception when unique_violation then
    raise exception 'evento_invalido';
  end;
  if p_capa is not null then perform private.evento_gravar_capa(p_post, p_capa, v_uid); end if;

  perform private.registrar_auditoria(v_uid, 'evento_criado', 'evento', v_id::text, null,
                                      jsonb_build_object('titulo', c.o_titulo, 'inicio', d.o_inicio, 'organizador', v_amplo));
  return jsonb_build_object('id', v_id, 'post_id', p_post);
end;
$$;
-- create or replace preserva os privilégios já concedidos (revogado de public/anon; liberado a authenticated).
