-- Ticket 68e: enquete também aceita tema (pedido do dono, 30/12/2026; antes o banco recusava).
-- Evento e aviso da Agenda continuam sem tema. O teto de 3 aplicações em 24 h é o mesmo (private.registrar_uso_tema, chamado por
-- publicar_post). Clientes antigos seguem funcionando: p_tema é opcional. Pede manutenção ligada ao aplicar (recria funções em uso).

-- A assinatura muda (parâmetro novo): derruba a antiga para não sobrar versão ambígua.
drop function public.publicar_post_com_enquete(uuid, text, text[], integer);
create function public.publicar_post_com_enquete(p_id uuid, p_texto text, p_opcoes text[], p_duracao_min integer, p_tema text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ops text[] := '{}';
  v_t text;
  v_r jsonb;
  v_i integer;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_opcoes is null or coalesce(array_length(p_opcoes, 1), 0) not between 2 and 4 then
    raise exception 'enquete_invalida';
  end if;
  if p_duracao_min is null or p_duracao_min not in (60, 360, 1440, 4320, 10080) then
    raise exception 'enquete_invalida';
  end if;
  foreach v_t in array p_opcoes loop
    v_t := private.normalizar_texto_post(v_t);
    if v_t is null or char_length(v_t) not between 1 and 40 or v_t ~ '[\x00-\x1f\x7f]' then
      raise exception 'enquete_invalida';
    end if;
    if lower(v_t) = any (select lower(x) from unnest(v_ops) x) then
      raise exception 'enquete_invalida';
    end if;
    v_ops := v_ops || v_t;
  end loop;

  v_r := public.publicar_post(p_id, p_texto, '[]'::jsonb, p_tema);
  insert into public.enquete (post_id, encerra_em) values (p_id, now() + make_interval(mins => p_duracao_min));
  for v_i in 1 .. array_length(v_ops, 1) loop
    insert into public.enquete_opcao (post_id, posicao, texto) values (p_id, v_i, v_ops[v_i]);
  end loop;
  return v_r;
end;
$$;
revoke all on function public.publicar_post_com_enquete(uuid, text, text[], integer, text) from public, anon;
grant execute on function public.publicar_post_com_enquete(uuid, text, text[], integer, text) to authenticated;

-- Editar: igual à versão da 68b, só que a enquete deixa de recusar tema (mesma assinatura; os privilégios são mantidos).
create or replace function public.editar_post(p_id uuid, p_texto text, p_tema text default null, p_mudar_tema boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_tema text := nullif(btrim(coalesce(p_tema, '')), '');
  v_post public.post;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v_post from public.post where id = p_id and removido_em is null for update;
  if not found or v_post.autor_id <> v_uid then
    raise exception 'post_nao_encontrado';
  end if;
  if now() > v_post.criado_em + interval '30 minutes' then
    raise exception 'janela_expirada';
  end if;
  if not private.texto_post_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if v_texto = '' and not exists (select 1 from public.post_imagem i where i.post_id = p_id) then
    raise exception 'post_vazio';
  end if;
  if coalesce(p_mudar_tema, false) then
    if v_tema is not null and not private.tema_post_valido(v_tema) then
      raise exception 'tema_invalido';
    end if;
    if v_tema is not null and (v_post.evento_id is not null or v_post.agenda_id is not null) then
      raise exception 'tema_indisponivel';
    end if;
    if v_tema is distinct from v_post.tema then
      update public.post set tema = v_tema where id = p_id;
      if v_tema is not null then
        perform private.registrar_uso_tema(v_uid, p_id, v_tema);
      end if;
    end if;
  end if;
  if v_texto <> v_post.texto then
    update public.post set texto = v_texto, editado_em = now() where id = p_id;
    perform private.registrar_mencoes(p_id, v_uid, v_texto);
  end if;
end;
$$;
