-- Fatia 12: menções (@usuario) em posts. Decisões do dono: qualquer membro ativo pode ser marcado (com limites),
-- aviso no sino e por push (preferência própria), e o @ vira link no texto.
-- Segurança: a validação do @ acontece só aqui, dentro do banco, ao publicar ou editar; o cliente apenas sugere.
-- post_mencao tem RLS ligada, sem política e sem privilégio: leitura e escrita só por funções security definer.

create table public.post_mencao (
  post_id uuid not null references public.post (id) on delete cascade,
  mencionado_id uuid not null references public.perfil (id) on delete cascade,
  autor_id uuid not null references public.perfil (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (post_id, mencionado_id),
  check (mencionado_id <> autor_id)
);
alter table public.post_mencao enable row level security;
revoke all on public.post_mencao from anon, authenticated;
create index post_mencao_autor_idx on public.post_mencao (autor_id, criado_em desc);
create index post_mencao_mencionado_idx on public.post_mencao (mencionado_id);

-- Um aviso de menção por pessoa e por post, mesmo se o autor tirar e pôr o @ de novo na edição.
create unique index notificacao_mencao_unica on public.notificacao (destinatario_id, post_id) where tipo = 'mencao';

alter table public.push_preferencia add column mencao boolean not null default true;

-- ---------------------------------------------------------------------------
-- Extração e registro
-- ---------------------------------------------------------------------------
-- @usuario só conta se vier no início ou depois de espaço/pontuação (e-mail como a@b.com não conta).
create function private.extrair_mencoes(p_texto text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct g[1]), '{}'::text[])
    from regexp_matches(lower(coalesce(p_texto, '')), '(?:^|[^a-z0-9_.@])@([a-z0-9_]+(?:\.[a-z0-9_]+)*)', 'g') as t(g)
   where char_length(g[1]) between 3 and 30;
$$;

-- Chamada por publicar_post e editar_post (já validados como o autor). Erros: mencoes_excesso (mais de 5 pessoas no post)
-- e limite_mencoes (mais de 30 marcações novas em 24 h). Só avisa quem é marcado pela primeira vez neste post.
create function private.registrar_mencoes(p_post uuid, p_autor uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_novos uuid[];
begin
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_ids
    from public.perfil p
   where p.usuario = any (private.extrair_mencoes(p_texto)) and p.status = 'ativo' and p.id <> p_autor;
  if cardinality(v_ids) > 5 then raise exception 'mencoes_excesso'; end if;

  perform pg_advisory_xact_lock(hashtextextended('mencao:' || p_autor::text, 0));
  select coalesce(array_agg(x), '{}'::uuid[]) into v_novos
    from unnest(v_ids) x
   where not exists (select 1 from public.post_mencao m where m.post_id = p_post and m.mencionado_id = x);
  if cardinality(v_novos) > 0 and
     (select count(*) from public.post_mencao m where m.autor_id = p_autor and m.criado_em > now() - interval '24 hours')
       + cardinality(v_novos) > 30 then
    raise exception 'limite_mencoes';
  end if;

  delete from public.post_mencao where post_id = p_post and mencionado_id <> all (v_ids);
  insert into public.post_mencao (post_id, mencionado_id, autor_id)
  select p_post, x, p_autor from unnest(v_novos) x;
  insert into public.notificacao (destinatario_id, tipo, ator_id, post_id)
  select x, 'mencao', p_autor, p_post from unnest(v_novos) x
  on conflict (destinatario_id, post_id) where tipo = 'mencao' do nothing;
end;
$$;
revoke all on function private.extrair_mencoes(text), private.registrar_mencoes(uuid, uuid, text) from public, anon, authenticated;

-- publicar_post e editar_post: mesmas regras de antes, mais o registro das menções.
create or replace function public.publicar_post(p_id uuid, p_texto text, p_imagens jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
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

  -- Serializa por autor para o limite não ser furado por requisições simultâneas.
  perform pg_advisory_xact_lock(hashtextextended('post:' || v_uid::text, 0));
  if (select count(*) from public.post
       where autor_id = v_uid and criado_em > now() - interval '1 hour') >= 30 then
    raise exception 'limite_posts';
  end if;

  insert into public.post (id, autor_id, texto) values (p_id, v_uid, v_texto);

  for v_img in select value from jsonb_array_elements(p_imagens) loop
    if jsonb_typeof(v_img) <> 'object' then
      raise exception 'imagens_invalidas';
    end if;
    v_path := v_img ->> 'path';
    -- O caminho é <autor>/<post>/<posição>.<ext>: amarra o arquivo ao autor e ao post.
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

create or replace function public.editar_post(p_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := private.normalizar_texto_post(p_texto);
  v_post public.post;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select * into v_post from public.post where id = p_id and removido_em is null for update;
  -- Mesmo erro para "não existe" e "não é seu": não revela nada a terceiros.
  if not found or v_post.autor_id <> v_uid then
    raise exception 'post_nao_encontrado';
  end if;
  -- Janela de 30 minutos calculada no servidor.
  if now() > v_post.criado_em + interval '30 minutes' then
    raise exception 'janela_expirada';
  end if;
  if not private.texto_post_ok(v_texto) then
    raise exception 'texto_invalido';
  end if;
  if v_texto = '' and not exists (select 1 from public.post_imagem i where i.post_id = p_id) then
    raise exception 'post_vazio';
  end if;
  if v_texto <> v_post.texto then
    update public.post set texto = v_texto, editado_em = now() where id = p_id;
    perform private.registrar_mencoes(p_id, v_uid, v_texto);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sugestão ao digitar @ (quem eu sigo vem primeiro) e links no texto
-- ---------------------------------------------------------------------------
create function public.sugerir_mencoes(p_q text default '')
returns table (usuario text, nome text, eu_sigo boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := lower(btrim(coalesce(p_q, '')));
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not private.consumir_limite('sugerir_mencoes', 120) then raise exception 'limite_acoes'; end if;
  if v_q !~ '^[a-z0-9_.]{0,30}$' then return; end if;
  return query
    select p.usuario, p.nome,
           exists (select 1 from public.seguidor s where s.seguidor_id = auth.uid() and s.seguido_id = p.id) as eu_sigo
      from public.perfil p
     where p.status = 'ativo' and p.id <> auth.uid()
       and p.usuario like replace(replace(v_q, '_', '\_'), '%', '\%') || '%'
     order by 3 desc, p.usuario
     limit 8;
end;
$$;

-- Quem foi marcado nos posts pedidos (só perfis ativos): o texto usa isto para virar link.
create function public.mencoes_de_posts(p_ids uuid[])
returns table (post_id uuid, usuario text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 50 then raise exception 'pedido_invalido'; end if;
  return query
    select m.post_id, p.usuario
      from public.post_mencao m
      join public.post po on po.id = m.post_id and po.removido_em is null
      join public.perfil p on p.id = m.mencionado_id and p.status = 'ativo'
     where m.post_id = any (p_ids);
end;
$$;

-- ---------------------------------------------------------------------------
-- Push: preferência "Menções"
-- ---------------------------------------------------------------------------
create or replace function public.push_estado(p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); r public.push_preferencia;
begin
  if v_uid is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into r from public.push_preferencia where perfil_id = v_uid;
  return jsonb_build_object(
    'neste_aparelho', p_endpoint is not null and exists (select 1 from public.push_assinatura where endpoint = p_endpoint and perfil_id = v_uid),
    'aparelhos', (select count(*) from public.push_assinatura where perfil_id = v_uid),
    'seguidor', coalesce(r.seguidor, true), 'curtida', coalesce(r.curtida, true),
    'comentario', coalesce(r.comentario, true), 'instant', coalesce(r.instant, true), 'mencao', coalesce(r.mencao, true));
end;
$$;

drop function public.push_definir_preferencias(boolean, boolean, boolean, boolean);
create function public.push_definir_preferencias(p_seguidor boolean, p_curtida boolean, p_comentario boolean, p_instant boolean, p_mencao boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_seguidor is null or p_curtida is null or p_comentario is null or p_instant is null or p_mencao is null then raise exception 'preferencia_invalida'; end if;
  if not private.consumir_limite('push_preferencias', 30) then raise exception 'limite_acoes'; end if;
  insert into public.push_preferencia (perfil_id, seguidor, curtida, comentario, instant, mencao)
  values (auth.uid(), p_seguidor, p_curtida, p_comentario, p_instant, p_mencao)
  on conflict (perfil_id) do update
    set seguidor = excluded.seguidor, curtida = excluded.curtida, comentario = excluded.comentario, instant = excluded.instant, mencao = excluded.mencao;
end;
$$;

create or replace function public.push_preparar(p_notificacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  nt public.notificacao;
  v_nome text; v_usuario text; v_corpo text; v_url text; v_tag text;
  v_quer boolean; v_subs jsonb; v_cont integer;
begin
  select * into nt from public.notificacao where id = p_notificacao;
  if not found or nt.lida_em is not null or nt.criado_em < now() - interval '10 minutes' or nt.ator_id is null then
    return null;
  end if;
  if not exists (select 1 from public.perfil p where p.id = nt.destinatario_id and p.status = 'ativo') then return null; end if;
  select left(regexp_replace(p.nome, '[[:cntrl:]]', '', 'g'), 60), p.usuario into v_nome, v_usuario
    from public.perfil p where p.id = nt.ator_id and p.status = 'ativo';
  if v_nome is null then return null; end if;

  select case nt.tipo
           when 'seguidor' then coalesce(pp.seguidor, true)
           when 'curtida' then coalesce(pp.curtida, true)
           when 'comentario' then coalesce(pp.comentario, true)
           when 'instant' then coalesce(pp.instant, true)
           when 'reacao_instant' then coalesce(pp.instant, true)
           when 'mencao' then coalesce(pp.mencao, true)
           else false end
    into v_quer
    from (select 1) x left join public.push_preferencia pp on pp.perfil_id = nt.destinatario_id;
  if not v_quer then return null; end if;

  case nt.tipo
    when 'seguidor' then v_corpo := v_nome || ' começou a seguir você'; v_url := '/u/' || v_usuario; v_tag := 'seguidor:' || nt.ator_id;
    when 'curtida' then v_corpo := v_nome || ' curtiu o seu post'; v_url := '/post/' || nt.post_id; v_tag := 'curtida:' || nt.post_id;
    when 'comentario' then v_corpo := v_nome || ' comentou no seu post'; v_url := '/post/' || nt.post_id; v_tag := 'comentario:' || nt.post_id;
    when 'mencao' then v_corpo := v_nome || ' marcou você em um post'; v_url := '/post/' || nt.post_id; v_tag := 'mencao:' || nt.post_id;
    when 'instant' then v_corpo := v_nome || ' enviou um Instant'; v_url := '/instants'; v_tag := 'instant:' || nt.ator_id;
    else v_corpo := v_nome || ' reagiu ao seu Instant'; v_url := '/instants'; v_tag := 'reacao:' || nt.ator_id;
  end case;
  if (nt.tipo in ('curtida', 'comentario', 'mencao') and nt.post_id is null) then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_subs from public.push_assinatura s where s.perfil_id = nt.destinatario_id;
  if v_subs = '[]'::jsonb then return null; end if;

  -- Teto de 30 pushes por hora por pessoa (a notificação dentro do app continua existindo).
  insert into private.limite_uso as l (perfil_id, acao, janela, n)
  values (nt.destinatario_id, 'push_envio', date_trunc('hour', now()), 1)
  on conflict (perfil_id, acao, janela) do update set n = l.n + 1
  returning l.n into v_cont;
  if v_cont > 30 then return null; end if;

  return jsonb_build_object('corpo', v_corpo, 'url', v_url, 'tag', v_tag, 'assinaturas', v_subs);
end;
$$;

create or replace function private.notificacao_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if new.tipo not in ('seguidor', 'curtida', 'comentario', 'instant', 'reacao_instant', 'mencao') then return new; end if;
  if not exists (select 1 from public.push_assinatura where perfil_id = new.destinatario_id) then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_enviar_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token';
  if v_url is null or v_token is null then return new; end if;
  perform net.http_post(url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token),
    body := jsonb_build_object('notificacao', new.id), timeout_milliseconds := 10000);
  return new;
exception when others then
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.sugerir_mencoes(text), public.mencoes_de_posts(uuid[]),
  public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean)
  from public, anon;
grant execute on function
  public.sugerir_mencoes(text), public.mencoes_de_posts(uuid[]),
  public.push_definir_preferencias(boolean, boolean, boolean, boolean, boolean)
  to authenticated;
