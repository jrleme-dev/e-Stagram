-- Ticket 61: menções só entre seguidores mútuos; só o admin marca sem seguir e usa @todos.
--
-- Regras:
--  * Membro comum só marca (e só vê nas sugestões) quem é mútuo dele: os dois se seguem, os dois ativos, sem bloqueio
--    (private.sao_mutuos). Marcação fora disso é ignorada em silêncio, como @usuário inexistente (sem link, sem aviso e sem
--    revelar se a pessoa existe).
--  * Admin (ativo e com 2FA, private.eh_admin) marca qualquer membro ativo sem precisar seguir (bloqueio continua valendo)
--    e é o único que usa @todos: um aviso de menção para cada membro ativo (menos ele e quem tem bloqueio com ele).
--  * @todos: no máximo 3 por dia por admin (limite_todos, contado na própria auditoria: cada uso grava `mencao_todos` em log_auditoria), não conta nas 5 pessoas por texto nem nas 30 marcações por dia,
--    e quem já recebeu aviso daquele post/comentário não recebe de novo (editar não reenvia).
--  * "todos" e "todas" passam a ser @usuários reservados (hoje nenhuma conta usa).

create or replace function private.usuario_reservado_sistema(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p = any (array['admin', 'administrador', 'suporte', 'estagram', 'e.stagram', 'e_stagram',
                        'root', 'sistema', 'moderacao', 'moderador', 'ajuda', 'contato', 'todos', 'todas']);
$$;

-- Sugestões: membro comum só vê mútuos; admin vê qualquer membro ativo e, se o trecho combinar, "todos" em primeiro.
create or replace function public.sugerir_mencoes(p_q text default '')
returns table (usuario text, nome text, eu_sigo boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_q text := lower(btrim(coalesce(p_q, '')));
  v_admin boolean;
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('sugerir_mencoes', 120) then raise exception 'limite_acoes'; end if;
  if v_q !~ '^[a-z0-9_.]{0,30}$' then return; end if;
  v_admin := private.eh_admin();
  return query
    select r.usuario, r.nome, r.eu_sigo from (
      select 0 as ordem, 'todos'::text as usuario, 'Todos os membros'::text as nome, false as eu_sigo
       where v_admin and 'todos' like replace(replace(v_q, '_', '\_'), '%', '\%') || '%'
      union all
      select 1, p.usuario, p.nome,
             exists (select 1 from public.seguidor s where s.seguidor_id = auth.uid() and s.seguido_id = p.id)
        from public.perfil p
       where p.status = 'ativo' and p.id <> auth.uid()
         and p.usuario like replace(replace(v_q, '_', '\_'), '%', '\%') || '%'
         and (v_admin and not private.bloqueados(auth.uid(), p.id) or private.sao_mutuos(auth.uid(), p.id))
    ) r
    order by r.ordem, r.eu_sigo desc, r.usuario
    limit 8;
end;
$$;

-- Posts.
create or replace function private.registrar_mencoes(p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pedidos text[] := private.extrair_mencoes(p_texto);
  v_admin boolean := p_autor = auth.uid() and private.eh_admin();
  v_ids uuid[];
  v_novos uuid[];
  v_alvo uuid[];
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (v_pedidos) and p.status = 'ativo' and p.id <> p_autor
     and not private.bloqueados(p_autor, p.id)
     and (v_admin or private.sao_mutuos(p_autor, p.id));
  if cardinality(v_ids) > 5 then raise exception 'mencoes_excesso'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select coalesce(array_agg(x), '{}'::uuid[]) into v_novos
    from unnest(v_ids) x
   where not exists (select 1 from public.post_mencao m where m.post_id = p_post and m.mencionado_id = x);
  if cardinality(v_novos) > 0 and
     (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + (select count(*) from public.comentario_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + cardinality(v_novos) > 30 then
    raise exception 'limite_mencoes';
  end if;

  delete from public.post_mencao where post_id = p_post and mencionado_id <> all (v_ids);
  insert into public.post_mencao (post_id, mencionado_id, autor_id)
  select p_post, x, p_autor from unnest(v_novos) x;
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id)
  select x, 'mencao', p_autor, p_post from unnest(v_novos) x
  on conflict (destinatario_id, post_id) where tipo = 'mencao' and comentario_id is null do nothing;

  -- @todos (só admin): quem ainda não tem aviso de menção deste post.
  if v_admin and 'todos' = any (v_pedidos) then
    select coalesce(array_agg(p.id), '{}'::uuid[]) into v_alvo
      from public.perfil p
     where p.status = 'ativo' and p.id <> p_autor and not private.bloqueados(p_autor, p.id)
       and not exists (select 1 from public.notificacao n
                        where n.destinatario_id = p.id and n.tipo = 'mencao' and n.post_id = p_post and n.comentario_id is null);
    if cardinality(v_alvo) > 0 then
      if (select count(*) from public.log_auditoria l where l.ator = p_autor and l.acao = 'mencao_todos' and l.criado_em > now() - interval '24 hours') >= 3 then
        raise exception 'limite_todos';
      end if;
      perform private.registrar_auditoria(p_autor, 'mencao_todos', 'post', p_post::text, null, jsonb_build_object('destinatarios', cardinality(v_alvo)));
      insert into public.notificacao (destinatario_id, tipo, ator_id, post_id)
      select x, 'mencao', p_autor, p_post from unnest(v_alvo) x
      on conflict (destinatario_id, post_id) where tipo = 'mencao' and comentario_id is null do nothing;
    end if;
  end if;
end;
$$;
revoke all on function private.registrar_mencoes(uuid, uuid, text) from public, anon, authenticated;

-- Comentários e respostas (na criação e na edição: só quem ainda não estava marcado é avisado).
create or replace function private.registrar_mencoes_comentario(p_comentario uuid, p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pedidos text[] := private.extrair_mencoes(p_texto);
  v_admin boolean := p_autor = auth.uid() and private.eh_admin();
  v_todos uuid[];
  v_ids uuid[];
  v_alvo uuid[];
  v_total integer;
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_todos
    from public.perfil p
   where p.usuario = any (v_pedidos) and p.status = 'ativo' and p.id <> p_autor
     and not private.bloqueados(p_autor, p.id)
     and (v_admin or private.sao_mutuos(p_autor, p.id));
  if cardinality(v_todos) > 5 then raise exception 'mencoes_excesso'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select coalesce(array_agg(x), '{}'::uuid[]) into v_ids from unnest(v_todos) x
   where not exists (select 1 from public.comentario_mencao m where m.comentario_id = p_comentario and m.mencionado_id = x);
  if cardinality(v_ids) > 0 then
    select (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
         + (select count(*) from public.comentario_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
         + cardinality(v_ids) into v_total;
    if v_total > 30 then raise exception 'limite_mencoes'; end if;
    insert into public.comentario_mencao (comentario_id, mencionado_id, autor_id)
    select p_comentario, x, p_autor from unnest(v_ids) x;
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
    select x, 'mencao', p_autor, p_post, p_comentario from unnest(v_ids) x
    on conflict (destinatario_id, comentario_id) where tipo = 'mencao' and comentario_id is not null do nothing;
  end if;

  if v_admin and 'todos' = any (v_pedidos) then
    select coalesce(array_agg(p.id), '{}'::uuid[]) into v_alvo
      from public.perfil p
     where p.status = 'ativo' and p.id <> p_autor and not private.bloqueados(p_autor, p.id)
       and not exists (select 1 from public.notificacao n
                        where n.destinatario_id = p.id and n.tipo = 'mencao' and n.comentario_id = p_comentario);
    if cardinality(v_alvo) > 0 then
      if (select count(*) from public.log_auditoria l where l.ator = p_autor and l.acao = 'mencao_todos' and l.criado_em > now() - interval '24 hours') >= 3 then
        raise exception 'limite_todos';
      end if;
      perform private.registrar_auditoria(p_autor, 'mencao_todos', 'comentario', p_comentario::text, null, jsonb_build_object('destinatarios', cardinality(v_alvo)));
      insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
      select x, 'mencao', p_autor, p_post, p_comentario from unnest(v_alvo) x
      on conflict (destinatario_id, comentario_id) where tipo = 'mencao' and comentario_id is not null do nothing;
    end if;
  end if;
end;
$$;
revoke all on function private.registrar_mencoes_comentario(uuid, uuid, uuid, text) from public, anon, authenticated;
