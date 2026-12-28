-- Ticket 68b: posts com tema (Academia, Corrida, Natação, Churrasco, Carnaval, Futebol, Aniversário, Viagem, Café e Música).
-- Escolha opcional de qualquer membro ativo em post comum (texto, imagem, GIF), na criação ou na edição (janela de 30 min).
-- Não vale em Evento, aviso da Agenda nem enquete. Teto de 3 aplicações por pessoa em 24 h, contadas no banco: criar com tema e
-- editar para pôr ou trocar o tema contam; tirar o tema não conta; apagar o post não devolve. Clientes antigos seguem funcionando:
-- o parâmetro novo é opcional e a coluna nova só chega a mais no feed (eles ignoram o que não conhecem).
-- Acrescentar um tema novo = redefinir private.tema_post_valido (migration pequena, sem reescrever a tabela).
-- Pede manutenção ligada ao aplicar (recria publicar_post, editar_post e feed_posts).

create function private.tema_post_valido(p_tema text) returns boolean
language sql immutable set search_path = '' as $$
  select p_tema in ('academia', 'corrida', 'natacao', 'churrasco', 'carnaval', 'futebol', 'aniversario', 'viagem', 'cafe', 'musica');
$$;

alter table public.post add column tema text;
alter table public.post add constraint post_tema_valido check (tema is null or private.tema_post_valido(tema));
alter table public.post add constraint post_tema_so_post_comum check (tema is null or (evento_id is null and agenda_id is null));

-- Registro das aplicações de tema (só para o teto). Sem política: o cliente nunca lê nem grava; só as funções abaixo.
-- Sem chave estrangeira para o post: apagar o post não devolve a cota. Linhas com mais de 2 dias são descartadas na própria função.
create table public.post_tema_uso (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  post_id uuid not null,
  tema text not null check (private.tema_post_valido(tema)),
  criado_em timestamptz not null default now()
);
create index post_tema_uso_perfil_idx on public.post_tema_uso (perfil_id, criado_em desc);
alter table public.post_tema_uso enable row level security;
revoke all on public.post_tema_uso from anon, authenticated;

create function private.registrar_uso_tema(p_perfil uuid, p_post uuid, p_tema text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('tema:' || p_perfil::text, 0));
  delete from public.post_tema_uso where perfil_id = p_perfil and criado_em < now() - interval '2 days';
  if (select count(*) from public.post_tema_uso where perfil_id = p_perfil and criado_em > now() - interval '24 hours') >= 3 then
    raise exception 'limite_temas';
  end if;
  insert into public.post_tema_uso (perfil_id, post_id, tema) values (p_perfil, p_post, p_tema);
end;
$$;
revoke all on function private.registrar_uso_tema(uuid, uuid, text) from public, anon, authenticated;

-- Publicar: parâmetro novo opcional (p_tema). A enquete chama sem tema (post com enquete não tem tema).
drop function public.publicar_post(uuid, text, jsonb);
create function public.publicar_post(p_id uuid, p_texto text, p_imagens jsonb default '[]'::jsonb, p_tema text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_tema text := nullif(btrim(coalesce(p_tema, '')), '');
  v_n integer;
  v_i integer := 0;
  v_img jsonb;
  v_path text;
  v_larg integer;
  v_alt integer;
  v_alt_txt text;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'post_invalido';
  end if;
  if not private.texto_post_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if v_tema is not null and not private.tema_post_valido(v_tema) then
    raise exception 'tema_invalido';
  end if;
  if p_imagens is null or jsonb_typeof(p_imagens) <> 'array' then
    raise exception 'imagens_invalidas';
  end if;
  v_n := jsonb_array_length(p_imagens);
  if v_n > 4 then
    raise exception 'imagens_invalidas';
  end if;
  if v_texto = '' and v_n = 0 then
    raise exception 'post_vazio';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('post:' || v_uid::text, 0));
  if (select count(*) from public.post
       where autor_id = v_uid and criado_em > now() - interval '1 hour') >= 30 then
    raise exception 'limite_posts';
  end if;

  insert into public.post (id, autor_id, texto, tema) values (p_id, v_uid, v_texto, v_tema);
  if v_tema is not null then
    perform private.registrar_uso_tema(v_uid, p_id, v_tema);
  end if;

  for v_img in select value from jsonb_array_elements(p_imagens) loop
    if jsonb_typeof(v_img) <> 'object' then
      raise exception 'imagens_invalidas';
    end if;
    v_path := v_img ->> 'path';
    if v_path is null or v_path !~ ('^' || v_uid::text || '/' || p_id::text || '/' || v_i::text || '\.(webp|jpg)$') then
      raise exception 'imagens_invalidas';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'posts' and o.name = v_path
        and coalesce((o.metadata ->> 'size')::bigint, 0) between 1 and 5242880
    ) then
      raise exception 'imagens_invalidas';
    end if;
    if (v_img ->> 'largura') !~ '^\d{1,4}$' or (v_img ->> 'altura') !~ '^\d{1,4}$' then
      raise exception 'imagens_invalidas';
    end if;
    v_larg := (v_img ->> 'largura')::integer;
    v_alt := (v_img ->> 'altura')::integer;
    if v_larg not between 1 and 1600 or v_alt not between 1 and 1600 then
      raise exception 'imagens_invalidas';
    end if;
    v_alt_txt := nullif(btrim(coalesce(v_img ->> 'alt', '')), '');
    if v_alt_txt is not null and (char_length(v_alt_txt) > 200 or v_alt_txt ~ '[\x01-\x08\x0b-\x1f\x7f]') then
      raise exception 'imagens_invalidas';
    end if;
    insert into public.post_imagem (post_id, posicao, arquivo_path, largura, altura, texto_alt)
    values (p_id, v_i, v_path, v_larg, v_alt, v_alt_txt);
    v_i := v_i + 1;
  end loop;

  perform private.registrar_mencoes(p_id, v_uid, v_texto);

  return jsonb_build_object('id', p_id);
end;
$$;
revoke all on function public.publicar_post(uuid, text, jsonb, text) from public, anon;
grant execute on function public.publicar_post(uuid, text, jsonb, text) to authenticated;

-- Editar: p_mudar_tema = false (padrão, clientes antigos) não mexe no tema; true aplica p_tema (nulo = tirar o tema).
drop function public.editar_post(uuid, text);
create function public.editar_post(p_id uuid, p_texto text, p_tema text default null, p_mudar_tema boolean default false)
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
    if v_tema is not null and (v_post.evento_id is not null or v_post.agenda_id is not null
                               or exists (select 1 from public.enquete e where e.post_id = p_id)) then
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
revoke all on function public.editar_post(uuid, text, text, boolean) from public, anon;
grant execute on function public.editar_post(uuid, text, text, boolean) to authenticated;

-- Feed: devolve também o tema (última coluna).
drop function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer);
create function public.feed_posts(
  p_aba text, p_autor uuid default null, p_post_id uuid default null,
  p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 20)
returns table (id uuid, texto text, criado_em timestamptz, editado_em timestamptz, autor_id uuid, autor_usuario text, autor_nome text,
               autor_cargo text, autor_setor text, autor_avatar_path text, imagens jsonb, eh_meu boolean, curtidas integer,
               comentarios integer, eu_curti boolean, evento jsonb, agenda jsonb, tema text)
language sql stable set search_path = '' as $$
  select p.id, p.texto, p.criado_em, p.editado_em,
         p.autor_id, a.usuario, a.nome, a.cargo, a.setor, a.avatar_path,
         coalesce((
           select jsonb_agg(jsonb_build_object('path', i.arquivo_path, 'largura', i.largura,
                                               'altura', i.altura, 'alt', i.texto_alt) order by i.posicao)
             from public.post_imagem i where i.post_id = p.id
         ), '[]'::jsonb),
         p.autor_id = (select auth.uid()),
         p.curtidas_total, p.comentarios_total,
         exists (select 1 from public.curtida c where c.post_id = p.id and c.perfil_id = (select auth.uid())),
         case when ev.id is null then null else jsonb_build_object(
           'id', ev.id, 'titulo', ev.titulo, 'inicio', ev.inicio, 'fim', ev.fim, 'termina_em', ev.termina_em, 'dia_inteiro', ev.dia_inteiro,
           'local', ev."local", 'estado', ev.estado, 'trecho', left(ev.descricao, 200),
           'instante_vespera', private.evento_instante(ev.inicio, ev.dia_inteiro, 'vespera'),
           'instante_no_dia', private.evento_instante(ev.inicio, ev.dia_inteiro, 'no_dia'),
           'meu_lembrete', (select jsonb_build_object('vespera', l.na_vespera, 'no_dia', l.no_dia)
                              from public.evento_lembrete l
                             where l.evento_id = ev.id and l.perfil_id = (select auth.uid()))) end,
         ag.j,
         p.tema
    from public.post p
    join public.perfil a on a.id = p.autor_id
    left join public.evento ev on ev.id = p.evento_id
    left join lateral (select private.agenda_aviso(p.agenda_id, p_aba) as j where p.agenda_id is not null) ag on true
   where p.removido_em is null
     and (p.evento_id is null
          or (ev.id is not null and case p_aba
                when 'geral' then ev.no_feed_ate > now()
                when 'detalhe' then true
                else false end))
     and (p.agenda_id is null or ag.j is not null)
     and (p_post_id is null or p.id = p_post_id)
     and (p_autor is null or p.autor_id = p_autor)
     and case p_aba
           when 'geral' then true
           when 'seguindo' then (
             p.autor_id = (select auth.uid())
             or exists (select 1 from public.seguidor s
                         where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.autor_id))
           when 'perfil' then p_autor is not null
           when 'detalhe' then p_post_id is not null
           else false
         end
     and (p_cursor_em is null or (p.criado_em, p.id) < (p_cursor_em, p_cursor_id))
   order by p.criado_em desc, p.id desc
   limit greatest(1, least(coalesce(p_limite, 20), 50));
$$;
revoke all on function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer) to authenticated;
