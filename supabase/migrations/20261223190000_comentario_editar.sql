-- Ticket 60: editar o próprio comentário. Mesma regra do post: só o autor (membro ativo), nos primeiros 30 minutos, texto de 1 a 500
-- (o comentário só com figurinha pode ficar sem texto, como na criação); fica marcado como "editado". Limite de 10 edições por minuto.
-- Menções: as pessoas já marcadas não são avisadas de novo; as novas entram com os mesmos tetos de antes (5 por comentário, 30 por dia).
-- As linhas de menção antigas ficam (contam no teto diário, então editar para trocar de pessoa não fura o limite).
-- Os clientes antigos seguem funcionando: a coluna nova só chega a mais nas listas e eles ignoram campos que não conhecem.

alter table public.comentario add column editado_em timestamptz;

create or replace function private.registrar_mencoes_comentario(p_comentario uuid, p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_todos uuid[];
  v_ids uuid[];
  v_total integer;
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_todos
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor
     and not private.bloqueados(p_autor, p.id);
  if cardinality(v_todos) = 0 then return; end if;
  if cardinality(v_todos) > 5 then raise exception 'mencoes_excesso'; end if;
  -- Só as marcações ainda não registradas neste comentário (na criação, todas).
  select coalesce(array_agg(x), '{}'::uuid[]) into v_ids from unnest(v_todos) x
   where not exists (select 1 from public.comentario_mencao m where m.comentario_id = p_comentario and m.mencionado_id = x);
  if cardinality(v_ids) = 0 then return; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + (select count(*) from public.comentario_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + cardinality(v_ids) into v_total;
  if v_total > 30 then raise exception 'limite_mencoes'; end if;

  insert into public.comentario_mencao (comentario_id, mencionado_id, autor_id)
  select p_comentario, x, p_autor from unnest(v_ids) x;
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
  select x, 'mencao', p_autor, p_post, p_comentario from unnest(v_ids) x
  on conflict (destinatario_id, comentario_id) where tipo = 'mencao' and comentario_id is not null do nothing;
end;
$$;
revoke all on function private.registrar_mencoes_comentario(uuid, uuid, uuid, text) from public, anon, authenticated;

create function public.editar_comentario(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_c public.comentario;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v_c from public.comentario where id = p_id and removido_em is null for update;
  -- Mesmo erro para "não existe", "não é seu" e "post indisponível": não revela nada a terceiros.
  if not found or v_c.autor_id <> v_uid or not private.post_visivel(v_c.post_id) then
    raise exception 'comentario_nao_encontrado';
  end if;
  if now() > v_c.criado_em + interval '30 minutes' then
    raise exception 'janela_expirada';
  end if;
  if v_texto = '' and v_c.figurinha_id is null then
    raise exception 'comentario_vazio';
  end if;
  if v_texto <> '' and not private.texto_comentario_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if v_texto = v_c.texto then return; end if;
  if not private.consumir_limite('editar_comentario', 10) then
    raise exception 'limite_comentarios';
  end if;
  update public.comentario set texto = v_texto, editado_em = now() where id = p_id;
  if v_texto <> '' then
    perform private.registrar_mencoes_comentario(p_id, v_c.post_id, v_uid, v_texto);
  end if;
end;
$$;
revoke all on function public.editar_comentario(uuid, text) from public, anon;
grant execute on function public.editar_comentario(uuid, text) to authenticated;

-- Listas de comentários e respostas passam a trazer `editado_em` (última coluna).
drop function public.listar_comentarios(uuid, timestamptz, uuid, integer);
create function public.listar_comentarios(
  p_post_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer,
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean, figurinha_som_path text, editado_em timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()),
         (select count(*)::integer from public.comentario r where r.resposta_a = c.id and r.removido_em is null),
         c.figurinha_id, f.path, f.animada, f.som_path, c.editado_em
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
    left join public.figurinha f on f.id = c.figurinha_id
   where c.post_id = p_post_id and c.removido_em is null and c.resposta_a is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

drop function public.listar_respostas(uuid, timestamptz, uuid, integer);
create function public.listar_respostas(
  p_comentario_id uuid, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20
)
returns table (id uuid, texto text, criado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text, eh_meu boolean, respostas integer,
               figurinha_id uuid, figurinha_path text, figurinha_animada boolean, figurinha_som_path text, editado_em timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.texto, c.criado_em, c.autor_id, a.usuario, a.nome, c.autor_id = (select auth.uid()), 0,
         c.figurinha_id, f.path, f.animada, f.som_path, c.editado_em
    from public.comentario c
    join public.perfil a on a.id = c.autor_id
    left join public.figurinha f on f.id = c.figurinha_id
   where c.resposta_a = p_comentario_id and c.removido_em is null
     and (p_cursor_em is null or (c.criado_em, c.id) > (p_cursor_em, p_cursor_id))
   order by c.criado_em asc, c.id asc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;

revoke all on function public.listar_comentarios(uuid, timestamptz, uuid, integer), public.listar_respostas(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.listar_comentarios(uuid, timestamptz, uuid, integer), public.listar_respostas(uuid, timestamptz, uuid, integer) to authenticated;
