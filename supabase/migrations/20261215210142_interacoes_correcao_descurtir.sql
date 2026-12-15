-- Fatia 4: descurtir nunca deixa a notificação agrupada com qtd < 1 (check constraint).
-- Substituída logo em seguida por 20261215210147 (curtida do próprio autor não mexe em notificações).
create or replace function private.curtida_depois_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dest uuid;
begin
  update public.post set curtidas_total = greatest(curtidas_total - 1, 0) where id = old.post_id
  returning autor_id into v_dest;
  if v_dest is not null then
    delete from public.notificacao
     where destinatario_id = v_dest and post_id = old.post_id and tipo = 'curtida' and lida_em is null and qtd <= 1;
    update public.notificacao n
       set qtd = n.qtd - 1,
           ator_id = coalesce((select c.perfil_id from public.curtida c
                                where c.post_id = old.post_id and c.perfil_id <> v_dest
                                order by c.criado_em desc limit 1), n.ator_id)
     where n.destinatario_id = v_dest and n.post_id = old.post_id and n.tipo = 'curtida' and n.lida_em is null;
  end if;
  return null;
end;
$$;
