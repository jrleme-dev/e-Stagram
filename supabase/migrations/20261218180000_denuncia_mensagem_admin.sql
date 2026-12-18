-- Ticket 48e: fila de denúncias de mensagens para o admin. O admin NÃO lê conversas: só o recorte (até 20 mensagens, terminando na
-- denunciada) guardado por 30 dias quando alguém denuncia, e cada leitura é registrada em log_auditoria. Tudo exige admin com 2FA (aal2),
-- checado dentro das funções (private.exigir_admin). O recorte de denúncia improcedente é apagado na hora (menos dado guardado).

-- ---------------------------------------------------------------------------
-- Lista: para mensagem, o trecho NÃO mostra o conteúdo (só se abre pelo botão auditado); "removido" = recorte já expirado/apagado
-- ---------------------------------------------------------------------------
create or replace function public.admin_listar_denuncias(
  p_status public.status_denuncia default 'aberta',
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (
  id uuid, tipo text, motivo text, detalhe text, status text, criada_em timestamptz, denunciante text,
  alvo_id uuid, alvo_perfil_id uuid, alvo_usuario text, alvo_nome text, alvo_status text, trecho text,
  removido boolean, post_id uuid, abertas integer, resolvida_em timestamptz, resolucao text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return query
  select d.id, d.alvo_tipo::text, d.motivo::text, d.detalhe, d.status::text, d.criada_em, r.usuario,
         d.alvo_id, d.alvo_perfil_id, a.usuario, a.nome, a.status::text,
         case d.alvo_tipo
           when 'post' then (select left(p.texto, 200) from public.post p where p.id = d.alvo_id)
           when 'comentario' then (select left(c.texto, 200) from public.comentario c where c.id = d.alvo_id)
           when 'instant' then (select left(coalesce(i.legenda, '(sem legenda)'), 200) from public.instant i where i.id = d.alvo_id)
           when 'mensagem' then null
           else left(a.bio, 200) end,
         case d.alvo_tipo
           when 'post' then coalesce((select p.removido_em is not null from public.post p where p.id = d.alvo_id), true)
           when 'comentario' then coalesce((select c.removido_em is not null from public.comentario c where c.id = d.alvo_id), true)
           when 'instant' then coalesce((select i.desfeito_em is not null or i.arquivo_removido_em is not null
                                           from public.instant i where i.id = d.alvo_id), true)
           when 'mensagem' then not exists (select 1 from public.mensagem_recorte m where m.id = d.alvo_id and m.retido_ate > now())
           else false end,
         case d.alvo_tipo
           when 'post' then d.alvo_id
           when 'comentario' then (select c.post_id from public.comentario c where c.id = d.alvo_id)
           else null end,
         (select count(*)::integer from public.denuncia x
           where x.alvo_tipo = d.alvo_tipo and x.alvo_id = d.alvo_id and x.status = 'aberta'),
         d.resolvida_em, d.resolucao
    from public.denuncia d
    join public.perfil a on a.id = d.alvo_perfil_id
    left join public.perfil r on r.id = d.denunciante_id
   where d.status = p_status
     and (p_cursor_em is null or (d.criada_em, d.id) < (p_cursor_em, p_cursor_id))
   order by d.criada_em desc, d.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura do recorte: uma chamada = uma linha na auditoria, gravada antes de devolver o conteúdo
-- ---------------------------------------------------------------------------
create function public.admin_ver_recorte_mensagem(p_denuncia uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.denuncia; rc public.mensagem_recorte;
begin
  perform private.exigir_admin();
  if p_denuncia is null then raise exception 'recorte_indisponivel'; end if;
  select * into d from public.denuncia where id = p_denuncia and alvo_tipo = 'mensagem';
  if not found then raise exception 'recorte_indisponivel'; end if;
  select * into rc from public.mensagem_recorte where id = d.alvo_id and retido_ate > now();
  if not found then raise exception 'recorte_indisponivel'; end if;
  perform private.registrar_auditoria(auth.uid(), 'mensagem_recorte_visualizado_admin', 'denuncia', p_denuncia::text, null,
                                      jsonb_build_object('alvo_perfil', d.alvo_perfil_id, 'mensagem_id', rc.mensagem_id));
  return jsonb_build_object('denunciada', rc.mensagem_id, 'retido_ate', rc.retido_ate, 'mensagens', rc.mensagens);
end;
$$;

-- ---------------------------------------------------------------------------
-- Resolução: para mensagem, "remover_conteudo" apaga a mensagem denunciada para todos (fica a marca "mensagem apagada");
-- improcedente apaga o recorte na hora. Procedente mantém o recorte até vencer os 30 dias (evidência).
-- ---------------------------------------------------------------------------
create or replace function public.admin_resolver_denuncia(p_id uuid, p_procedente boolean, p_acao text, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_mot text;
  v public.denuncia;
  v_n integer;
  v_msg bigint;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  select * into v from public.denuncia where id = p_id and status = 'aberta' for update;
  if not found then raise exception 'denuncia_nao_encontrada'; end if;
  if p_procedente is null or p_acao not in ('nenhuma', 'remover_conteudo', 'suspender_autor')
     or (not p_procedente and p_acao <> 'nenhuma') then
    raise exception 'acao_invalida';
  end if;

  if p_acao = 'remover_conteudo' then
    if v.alvo_tipo = 'post' then
      perform private.moderar_remover_post(v.alvo_id, v_admin, v_mot);
    elsif v.alvo_tipo = 'comentario' then
      perform private.moderar_remover_comentario(v.alvo_id, v_admin, v_mot);
    elsif v.alvo_tipo = 'instant' then
      perform private.moderar_remover_instant(v.alvo_id, v_admin, v_mot);
    elsif v.alvo_tipo = 'mensagem' then
      select mensagem_id into v_msg from public.mensagem_recorte where id = v.alvo_id;
      if v_msg is null then raise exception 'acao_invalida'; end if;
      update public.mensagem set texto = null, removida_em = now(), atualizada_em = now()
       where id = v_msg and removida_em is null;
    else
      raise exception 'acao_invalida';
    end if;
  elsif p_acao = 'suspender_autor' then
    perform private.moderar_suspender(v.alvo_perfil_id, v_admin, v_mot);
  end if;

  update public.denuncia
     set status = case when p_procedente then 'procedente'::public.status_denuncia else 'improcedente'::public.status_denuncia end,
         resolvida_em = now(), resolvida_por = v_admin, resolucao = v_mot
   where alvo_tipo = v.alvo_tipo and alvo_id = v.alvo_id and status = 'aberta';
  get diagnostics v_n = row_count;
  if v.alvo_tipo = 'instant' then
    update public.instant set retido_ate = now() where id = v.alvo_id and retido_ate > now();
  end if;
  if v.alvo_tipo = 'mensagem' and not p_procedente then
    delete from public.mensagem_recorte where id = v.alvo_id;
  end if;
  perform private.registrar_auditoria(v_admin, 'denuncia_resolvida', 'denuncia', p_id::text, v_mot,
    jsonb_build_object('procedente', p_procedente, 'acao', p_acao, 'denuncias', v_n,
                       'alvo_tipo', v.alvo_tipo, 'alvo_id', v.alvo_id));
end;
$$;

revoke all on function public.admin_ver_recorte_mensagem(uuid) from public, anon;
grant execute on function public.admin_ver_recorte_mensagem(uuid) to authenticated;
