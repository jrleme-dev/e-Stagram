-- Quem reagiu: lista os @ de quem reagiu a um post ou comentário visível (decisão do dono, 16/12/2026).
-- Antes só o total era público. Continua sem acesso direto às tabelas; só esta função, para membro ativo.
create function public.quem_reagiu(p_tipo text, p_id uuid, p_limite integer default 100)
returns table (perfil_id uuid, usuario text, nome text, reacao text, eu boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_lim integer := least(greatest(coalesce(p_limite, 100), 1), 100);
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null or p_tipo is null or p_tipo not in ('post', 'comentario') then
    raise exception 'pedido_invalido';
  end if;
  if p_tipo = 'post' then
    if not private.post_visivel(p_id) then raise exception 'alvo_nao_encontrado'; end if;
    return query
      select p.id, p.usuario, p.nome, c.reacao, p.id = auth.uid()
        from public.curtida c
        join public.perfil p on p.id = c.perfil_id
       where c.post_id = p_id and p.status = 'ativo'
       order by c.criado_em desc, p.id desc
       limit v_lim;
  else
    if not private.comentario_visivel(p_id) then raise exception 'alvo_nao_encontrado'; end if;
    return query
      select p.id, p.usuario, p.nome, r.reacao, p.id = auth.uid()
        from public.comentario_reacao r
        join public.perfil p on p.id = r.perfil_id
       where r.comentario_id = p_id and p.status = 'ativo'
       order by r.criado_em desc, p.id desc
       limit v_lim;
  end if;
end;
$$;
revoke all on function public.quem_reagiu(text, uuid, integer) from public, anon;
grant execute on function public.quem_reagiu(text, uuid, integer) to authenticated;
