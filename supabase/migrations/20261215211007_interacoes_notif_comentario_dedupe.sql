-- Fatia 4 (segurança, abuso): no máximo uma notificação de comentário NÃO LIDA por par (autor do comentário, post).
-- Sem isso, 10 comentários/min poderiam inflar sem teto as notificações de quem foi alvo. Depois de lida, a próxima gera outra.
create or replace function private.comentario_depois_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid;
begin
  update public.post set comentarios_total = comentarios_total + 1 where id = new.post_id
  returning autor_id into v_dest;
  if v_dest is not null and v_dest <> new.autor_id
     and not exists (select 1 from public.notificacao n
                      where n.destinatario_id = v_dest and n.tipo = 'comentario' and n.ator_id = new.autor_id
                        and n.post_id = new.post_id and n.lida_em is null) then
    insert into public.notificacao (destinatario_id, tipo, ator_id, post_id, comentario_id)
    values (v_dest, 'comentario', new.autor_id, new.post_id, new.id);
  end if;
  return null;
end;
$$;
