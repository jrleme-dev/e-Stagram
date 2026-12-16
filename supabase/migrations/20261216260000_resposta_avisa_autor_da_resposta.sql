-- Pedido do dono em 16/12/2026: quem responde a uma RESPOSTA também avisa o autor dessa resposta.
-- A resposta continua anexada à raiz (um só nível visível), mas agora guardamos o comentário realmente respondido
-- (em_resposta_a). O aviso vai para o autor da raiz (como antes) e para o autor da resposta respondida, sem repetir
-- pessoa, sem avisar a si mesmo e no máximo um aviso não lido por par e post. O autor do post só recebe
-- "comentou no seu post" se não tiver sido avisado como autor da raiz ou da resposta.
-- Segurança: coluna preenchida só pela função (definer, search_path vazio); o cliente não escreve nela. Sem grant novo.

alter table public.comentario add column em_resposta_a uuid references public.comentario (id) on delete set null;

create or replace function public.comentar(p_id uuid, p_post_id uuid, p_texto text, p_resposta_a uuid default null, p_figurinha_id uuid default null)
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
  if v_texto = '' and p_figurinha_id is null then
    raise exception 'comentario_vazio';
  end if;
  if v_texto <> '' and not private.texto_comentario_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if p_post_id is null or not private.post_visivel(p_post_id) then
    raise exception 'post_nao_encontrado';
  end if;
  if p_resposta_a is not null then
    select c.id, c.resposta_a into v_pai
      from public.comentario c
      join public.perfil a on a.id = c.autor_id and a.status = 'ativo'
     where c.id = p_resposta_a and c.post_id = p_post_id and c.removido_em is null;
    if not found then
      raise exception 'comentario_nao_encontrado';
    end if;
    v_raiz := coalesce(v_pai.resposta_a, v_pai.id);
  end if;
  if p_figurinha_id is not null then
    if not exists (select 1 from public.figurinha where id = p_figurinha_id and removido_em is null) then
      raise exception 'figurinha_nao_encontrada';
    end if;
    if not private.consumir_limite('figurinha_uso', 20, 3600) then
      raise exception 'limite_figurinhas';
    end if;
  end if;
  if not private.consumir_limite('comentar', 10) then
    raise exception 'limite_comentarios';
  end if;
  insert into public.comentario (id, post_id, autor_id, texto, resposta_a, em_resposta_a, figurinha_id)
  values (p_id, p_post_id, v_uid, v_texto, v_raiz, p_resposta_a, p_figurinha_id);
  if v_texto <> '' then
    perform private.registrar_mencoes_comentario(p_id, p_post_id, v_uid, v_texto);
  end if;
end;
$$;

create or replace function private.comentario_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid; v_raiz_autor uuid; v_inter_autor uuid; v_alvo uuid;
begin
  update public.post set comentarios_total = comentarios_total + 1 where id = new.post_id
  returning autor_id into v_dest;
  if new.resposta_a is not null then
    select autor_id into v_raiz_autor from public.comentario where id = new.resposta_a;
    if new.em_resposta_a is not null and new.em_resposta_a <> new.resposta_a then
      select autor_id into v_inter_autor from public.comentario where id = new.em_resposta_a;
    end if;
    for v_alvo in
      select distinct x from (values (v_raiz_autor), (v_inter_autor)) t (x) where x is not null and x <> new.autor_id
    loop
      if not exists (select 1 from public.notificacao n
                      where n.destinatario_id = v_alvo and n.tipo = 'resposta' and n.ator_id = new.autor_id
                        and n.post_id = new.post_id and n.lida_em is null) then
        insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
        values (v_alvo, 'resposta', new.autor_id, new.post_id, new.id);
      end if;
    end loop;
  end if;
  if v_dest is not null and v_dest <> new.autor_id
     and v_dest is distinct from v_raiz_autor and v_dest is distinct from v_inter_autor
     and not exists (select 1 from public.notificacao n
                      where n.destinatario_id = v_dest and n.tipo = 'comentario' and n.ator_id = new.autor_id
                        and n.post_id = new.post_id and n.lida_em is null) then
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
    values (v_dest, 'comentario', new.autor_id, new.post_id, new.id);
  end if;
  return null;
end;
$$;
