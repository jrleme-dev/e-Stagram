-- Responder a um comentário (pedido do dono em 16/12/2026). Um só nível visível: responder a uma resposta
-- anexa a nova resposta ao comentário de origem (a "raiz"), então nunca há cadeia mais funda.
-- Segurança: o cliente não decide nada; validação de post, raiz e autor ativo dentro da função (security definer, search_path vazio).

alter table public.comentario add column resposta_a uuid references public.comentario (id) on delete cascade;
create index comentario_resposta_idx on public.comentario (resposta_a, criado_em, id) where resposta_a is not null and removido_em is null;

-- A assinatura muda (novo parâmetro com padrão): troca a função antiga para não haver duas versões chamáveis.
drop function public.comentar(uuid, uuid, text);
create function public.comentar(p_id uuid, p_post_id uuid, p_texto text, p_resposta_a uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_raiz uuid;
  v_pai record;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'comentario_invalido';
  end if;
  if v_texto = '' then
    raise exception 'comentario_vazio';
  end if;
  if not private.texto_comentario_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if p_post_id is null or not private.post_visivel(p_post_id) then
    raise exception 'post_nao_encontrado';
  end if;
  if p_resposta_a is not null then
    -- Mesma resposta para comentário inexistente, removido, de outro post ou de autor inativo (sem enumeração).
    select c.id, c.resposta_a into v_pai
      from public.comentario c
      join public.perfil a on a.id = c.autor_id and a.status = 'ativo'
     where c.id = p_resposta_a and c.post_id = p_post_id and c.removido_em is null;
    if not found then
      raise exception 'comentario_nao_encontrado';
    end if;
    v_raiz := coalesce(v_pai.resposta_a, v_pai.id);
  end if;
  if not private.consumir_limite('comentar', 10) then
    raise exception 'limite_comentarios';
  end if;
  insert into public.comentario (id, post_id, autor_id, texto, resposta_a) values (p_id, p_post_id, v_uid, v_texto, v_raiz);
end;
$$;

-- Notificações: o autor do comentário respondido recebe "respondeu ao seu comentário"; o autor do post continua
-- recebendo "comentou no seu post", salvo se for a mesma pessoa (uma só notificação). Máximo de uma não lida por par.
create or replace function private.comentario_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid; v_pai uuid;
begin
  update public.post set comentarios_total = comentarios_total + 1 where id = new.post_id
  returning autor_id into v_dest;
  if new.resposta_a is not null then
    select autor_id into v_pai from public.comentario where id = new.resposta_a;
    if v_pai is not null and v_pai <> new.autor_id
       and not exists (select 1 from public.notificacao n
                        where n.destinatario_id = v_pai and n.tipo = 'resposta' and n.ator_id = new.autor_id
                          and n.post_id = new.post_id and n.lida_em is null) then
      insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
      values (v_pai, 'resposta', new.autor_id, new.post_id, new.id);
    end if;
  end if;
  if v_dest is not null and v_dest <> new.autor_id and v_dest is distinct from v_pai
     and not exists (select 1 from public.notificacao n
                      where n.destinatario_id = v_dest and n.tipo = 'comentario' and n.ator_id = new.autor_id
                        and n.post_id = new.post_id and n.lida_em is null) then
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
    values (v_dest, 'comentario', new.autor_id, new.post_id, new.id);
  end if;
  return null;
end;
$$;

-- Remover um comentário remove também as respostas dele (cada uma ajusta o contador e apaga a própria notificação).
create or replace function private.comentario_depois_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.removido_em is null and new.removido_em is not null then
    update public.post set comentarios_total = greatest(comentarios_total - 1, 0) where id = new.post_id;
    delete from public.notificacao where comentario_id = new.id;
    if new.resposta_a is null then
      update public.comentario set removido_em = new.removido_em, removido_por = new.removido_por
       where resposta_a = new.id and removido_em is null;
    end if;
  end if;
  return null;
end;
$$;

-- Listagem: só comentários de primeiro nível, com a contagem de respostas; as respostas vêm por listar_respostas.
drop function public.listar_comentarios(uuid, timestamptz, uuid, integer);
create function public.listar_comentarios(
  p_post_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()),
         (select count(*)::integer from public.comentario r where r.resposta_a = c.id and r.removido_em is null)
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
   where c.post_id = p_post_id and c.removido_em is null and c.resposta_a is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

create function public.listar_respostas(
  p_comentario_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()), 0
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
   where c.resposta_a = p_comentario_id and c.removido_em is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

revoke all on function public.comentar(uuid, uuid, text, uuid), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.comentar(uuid, uuid, text, uuid), public.listar_comentarios(uuid, timestamptz, uuid, integer),
  public.listar_respostas(uuid, timestamptz, uuid, integer) to authenticated;
