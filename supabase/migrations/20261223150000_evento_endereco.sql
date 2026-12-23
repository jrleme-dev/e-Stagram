-- Ticket 54: endereço opcional do evento (o botão "Abrir no mapa" monta a busca no cliente; nada de coordenadas, mapa embutido
-- nem serviço externo). Sem manutenção obrigatória: só coluna opcional nova e funções recriadas com parâmetro novo opcional
-- (apps antigos, que não enviam o endereço, continuam funcionando; ao editar, null = manter o endereço atual).

alter table public.evento add column endereco text check (endereco is null or char_length(endereco) between 5 and 200);
grant select (endereco) on public.evento to authenticated;

drop function private.evento_campos(text, text, text, text);
create function private.evento_campos(
  p_titulo text, p_descricao text, p_local text, p_link text, p_endereco text,
  out o_titulo text, out o_descricao text, out o_local text, out o_link text, out o_endereco text
) language plpgsql immutable set search_path = '' as $$
begin
  o_titulo := btrim(coalesce(p_titulo, ''));
  o_local := btrim(coalesce(p_local, ''));
  o_descricao := btrim(replace(coalesce(p_descricao, ''), E'\r\n', E'\n'));
  o_link := nullif(btrim(coalesce(p_link, '')), '');
  -- Endereço (opcional): uma linha, 5 a 200 caracteres; vazio = sem endereço.
  o_endereco := nullif(btrim(coalesce(p_endereco, '')), '');
  if not private.agenda_linha_ok(o_titulo, 120) or char_length(o_titulo) < 3 then raise exception 'titulo_invalido'; end if;
  if not private.agenda_linha_ok(o_local, 120) or char_length(o_local) < 2 then raise exception 'local_invalido'; end if;
  if o_endereco is not null and (not private.agenda_linha_ok(o_endereco, 200) or char_length(o_endereco) < 5) then raise exception 'endereco_invalido'; end if;
  if o_descricao <> '' and not private.agenda_texto_ok(o_descricao, 2000) then raise exception 'descricao_invalida'; end if;
  if o_link is not null and (char_length(o_link) > 300
       or o_link !~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]<>"'']*)?$') then
    raise exception 'link_invalido';
  end if;
  return;
end;
$$;

create or replace function public.evento_obter(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.evento; v_post uuid; v_capa jsonb; v_cri jsonb; v_meu jsonb;
begin
  perform private.evento_exigir_membro();
  select * into v from public.evento e where e.id = p_id and e.expira_em > now();
  if not found then raise exception 'evento_nao_encontrado'; end if;
  select p.id into v_post from public.post p where p.evento_id = v.id;
  select jsonb_build_object('path', i.arquivo_path, 'largura', i.largura, 'altura', i.altura, 'alt', i.texto_alt)
    into v_capa from public.post_imagem i where i.post_id = v_post and i.posicao = 0;
  select jsonb_build_object('id', a.id, 'usuario', a.usuario, 'nome', a.nome) into v_cri from public.perfil a where a.id = v.criado_por;
  select jsonb_build_object('vespera', l.na_vespera, 'no_dia', l.no_dia) into v_meu
    from public.evento_lembrete l where l.evento_id = v.id and l.perfil_id = auth.uid();
  return jsonb_build_object(
    'id', v.id, 'titulo', v.titulo, 'descricao', v.descricao, 'inicio', v.inicio, 'fim', v.fim, 'dia_inteiro', v.dia_inteiro,
    'termina_em', v.termina_em, 'local', v."local", 'endereco', v.endereco, 'link', v.link, 'estado', v.estado, 'cancelado_em', v.cancelado_em,
    'total_lembretes', v.total_lembretes, 'post_id', v_post, 'capa', v_capa, 'criado_por', v_cri, 'meu_lembrete', v_meu,
    'pode_gerir', (v.criado_por = auth.uid() or private.eh_admin()), 'expira_em', v.expira_em,
    'instante_vespera', private.evento_instante(v.inicio, v.dia_inteiro, 'vespera'),
    'instante_no_dia', private.evento_instante(v.inicio, v.dia_inteiro, 'no_dia')
  );
end;
$$;

drop function public.evento_criar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb);
create function public.evento_criar(
  p_post uuid, p_titulo text, p_descricao text, p_inicio timestamptz, p_fim timestamptz,
  p_dia_inteiro boolean, p_local text, p_link text, p_capa jsonb default null, p_endereco text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c record; d record; v_id uuid;
begin
  perform private.evento_exigir_organizador();
  if p_post is null then raise exception 'evento_invalido'; end if;
  if not private.consumir_limite('evento_criar', 20, 3600) then raise exception 'limite_acoes'; end if;
  -- Serializa por organizador para o teto diário não ser furado por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('evento:' || v_uid::text, 0));
  if (select count(*) from public.evento where criado_por = v_uid and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'limite_eventos';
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
                                      jsonb_build_object('titulo', c.o_titulo, 'inicio', d.o_inicio));
  return jsonb_build_object('id', v_id, 'post_id', p_post);
end;
$$;

drop function public.evento_editar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, boolean);
create function public.evento_editar(
  p_id uuid, p_titulo text, p_descricao text, p_inicio timestamptz, p_fim timestamptz,
  p_dia_inteiro boolean, p_local text, p_link text, p_capa jsonb default null, p_remover_capa boolean default false,
  -- null = manter o endereço atual (apps antigos não enviam); texto vazio = remover; texto = definir.
  p_endereco text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.evento; c record; d record; v_post uuid; v_mudou text[] := '{}'; v_relevante boolean;
begin
  v := private.evento_travar_gestor(p_id);
  if v.estado <> 'ativo' then raise exception 'evento_cancelado'; end if;
  if v.termina_em <= now() then raise exception 'evento_encerrado'; end if;
  if not private.consumir_limite('evento_editar', 60, 3600) then raise exception 'limite_acoes'; end if;
  select * into c from private.evento_campos(p_titulo, p_descricao, p_local, p_link, coalesce(p_endereco, v.endereco));
  select * into d from private.evento_normalizar(p_inicio, p_fim, p_dia_inteiro);
  if d.o_termina <= now() then raise exception 'datas_invalidas'; end if;

  if c.o_titulo <> v.titulo then v_mudou := array_append(v_mudou, 'titulo'); end if;
  if c.o_descricao <> v.descricao then v_mudou := array_append(v_mudou, 'descricao'); end if;
  if d.o_inicio <> v.inicio or d.o_fim is distinct from v.fim or p_dia_inteiro <> v.dia_inteiro then v_mudou := array_append(v_mudou, 'data'); end if;
  if c.o_local <> v."local" then v_mudou := array_append(v_mudou, 'local'); end if;
  if c.o_link is distinct from v.link then v_mudou := array_append(v_mudou, 'link'); end if;
  -- Endereço entra na auditoria, mas não avisa quem marcou lembrete (o aviso de local continua só para o campo Local).
  if c.o_endereco is distinct from v.endereco then v_mudou := array_append(v_mudou, 'endereco'); end if;
  -- Só data/hora, local e link avisam quem marcou lembrete; título, descrição e capa não.
  v_relevante := v_mudou && array['data', 'local', 'link'];

  update public.evento
     set titulo = c.o_titulo, descricao = c.o_descricao, inicio = d.o_inicio, fim = d.o_fim, dia_inteiro = p_dia_inteiro,
         termina_em = d.o_termina, "local" = c.o_local, endereco = c.o_endereco, link = c.o_link, atualizado_em = now(),
         mudanca_em = case when v_relevante then now() else mudanca_em end
   where id = p_id;

  select p.id into v_post from public.post p where p.evento_id = p_id;
  if v_post is not null then
    perform set_config('estagram.evento_interno', 'on', true);
    update public.post set texto = private.evento_texto_post(c.o_titulo, d.o_inicio, p_dia_inteiro, c.o_local, 'ativo') where id = v_post;
    if p_remover_capa then
      delete from public.post_imagem where post_id = v_post and posicao = 0;
      v_mudou := array_append(v_mudou, 'capa');
    elsif p_capa is not null then
      perform private.evento_gravar_capa(v_post, p_capa, auth.uid());
      v_mudou := array_append(v_mudou, 'capa');
    end if;
  end if;

  perform private.registrar_auditoria(auth.uid(), 'evento_editado', 'evento', p_id::text, null,
                                      jsonb_build_object('campos', to_jsonb(v_mudou), 'por_criador', v.criado_por = auth.uid()));
end;
$$;

revoke all on function private.evento_campos(text, text, text, text, text) from public, anon, authenticated;
revoke all on function
  public.evento_criar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, text),
  public.evento_editar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, boolean, text)
  from public, anon;
grant execute on function
  public.evento_criar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, text),
  public.evento_editar(uuid, text, text, timestamptz, timestamptz, boolean, text, text, jsonb, boolean, text)
  to authenticated;
