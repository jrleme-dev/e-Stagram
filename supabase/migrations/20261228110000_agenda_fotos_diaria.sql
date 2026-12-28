-- Fotos da Agenda Diária. Somente imagens pequenas e normalizadas. Sem PDF e sem URLs públicas.
-- Requer agenda, agenda_leitura_pdf e agenda_aviso_feed. Aplicar em desenvolvimento primeiro.
begin;
create table private.agenda_foto (
  id uuid primary key default gen_random_uuid(),
  edicao_id uuid not null references public.agenda_edicao(id) on delete cascade,
  ordem smallint not null check (ordem between 0 and 7),
  legenda text not null default '' check (private.agenda_texto_ok(legenda, 240, 0) and legenda !~ '[\n\t]'),
  incluir boolean not null default false,
  vertical boolean not null,
  imagem bytea not null check (
    octet_length(imagem) between 16 and 262144 and
    substring(imagem from 1 for 4) = decode('52494646','hex') and
    substring(imagem from 9 for 4) = decode('57454250','hex')
  ),
  unique(edicao_id,ordem) deferrable initially deferred
);
alter table private.agenda_foto enable row level security;
revoke all on private.agenda_foto from public, anon, authenticated;

-- Uma única carga por rascunho do próprio editor. A cópia recebe novos IDs.
create function public.agenda_importar_fotos(p_id uuid, p_fotos jsonb default null, p_origem uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_importar_fotos', 20) then raise exception 'limite_acoes'; end if;
  perform 1 from public.agenda_edicao e where e.id=p_id and e.estado='rascunho' and e.tipo='diaria'
    and e.criada_por=auth.uid() and e.expira_em>now() for update;
  if not found or exists (select 1 from private.agenda_foto where edicao_id=p_id) then raise exception 'edicao_invalida'; end if;
  if p_origem is not null then
    perform 1 from public.agenda_edicao where id=p_origem and tipo='diaria' and expira_em>now() for share;
    if not found or p_origem=p_id then raise exception 'edicao_invalida'; end if;
    insert into private.agenda_foto(edicao_id, ordem, legenda, incluir, vertical, imagem)
      select p_id, ordem, legenda, incluir, vertical, imagem from private.agenda_foto where edicao_id=p_origem;
  else
    if p_fotos is null or jsonb_typeof(p_fotos)<>'array' or jsonb_array_length(p_fotos) not between 1 and 8
       or octet_length(p_fotos::text)>2850000 then raise exception 'dados_invalidos'; end if;
    insert into private.agenda_foto(edicao_id, ordem, legenda, vertical, imagem)
      select p_id, (pos-1)::smallint, coalesce(f->>'legenda',''), (f->>'vertical')::boolean, decode(f->>'webp','base64')
      from jsonb_array_elements(p_fotos) with ordinality as lista(f,pos);
  end if;
  get diagnostics n = row_count;
  return n;
end;
$$;

create function public.agenda_ler_foto(p_edicao uuid, p_foto uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.agenda_exigir_membro();
  return (select encode(f.imagem, 'base64') from private.agenda_foto f
    join public.agenda_edicao e on e.id=f.edicao_id
    where f.id=p_foto and f.edicao_id=p_edicao and e.expira_em>now()
    and ((e.estado='publicada' and f.incluir) or (e.estado='rascunho' and private.agenda_pode_editar())));
end;
$$;
revoke all on function public.agenda_importar_fotos(uuid,jsonb,uuid), public.agenda_ler_foto(uuid,uuid) from public, anon;
grant execute on function public.agenda_importar_fotos(uuid,jsonb,uuid), public.agenda_ler_foto(uuid,uuid) to authenticated;

create or replace function private.agenda_montar(p_id uuid, p_uid uuid, p_editor boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.agenda_edicao;
  v_quiz jsonb;
  v_resp public.agenda_quiz_resposta;
  v_q public.agenda_quiz;
  v_gab smallint;
begin
  select * into v from public.agenda_edicao e where e.id = p_id;
  if not found then return null; end if;
  select * into v_q from public.agenda_quiz q where q.edicao_id = p_id;
  if found then
    select g.correta into v_gab from public.agenda_quiz_gabarito g where g.edicao_id = p_id;
    select * into v_resp from public.agenda_quiz_resposta r where r.edicao_id = p_id and r.perfil_id = p_uid;
    v_quiz := jsonb_build_object('pergunta', v_q.pergunta, 'alternativas', to_jsonb(v_q.alternativas));
    if v_resp.edicao_id is not null then
      v_quiz := v_quiz || jsonb_build_object('resposta', jsonb_build_object(
        'escolhida', v_resp.escolhida, 'acertou', v_resp.correta, 'correta', v_gab, 'explicacao', v_q.explicacao));
    end if;
    if p_editor then
      v_quiz := v_quiz || jsonb_build_object('correta', v_gab, 'explicacao', v_q.explicacao);
    end if;
  end if;
  return jsonb_build_object(
    'id', v.id, 'tipo', v.tipo, 'data', v.data, 'titulo', v.titulo, 'subtitulo', v.subtitulo,
    'estado', v.estado, 'publicada_em', v.publicada_em, 'atualizada_em', v.atualizada_em,
    'blocos', coalesce((select jsonb_agg(jsonb_build_object('secao', b.secao, 'tipo', b.tipo, 'conteudo', b.conteudo) order by b.ordem)
                          from public.agenda_bloco b where b.edicao_id = v.id), '[]'::jsonb),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('secao', i.secao, 'titulo', i.titulo, 'fonte', i.fonte,
                                                           'resumo', i.resumo, 'link', i.link, 'destaque', i.destaque) order by i.ordem)
                         from public.agenda_item i where i.edicao_id = v.id), '[]'::jsonb),
    'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'legenda', f.legenda,
      'vertical', f.vertical, 'incluir', f.incluir) order by f.ordem)
      from private.agenda_foto f where f.edicao_id=v.id and (p_editor or f.incluir)), '[]'::jsonb),
    'quiz', v_quiz
  );
end;
$$;

create or replace function public.agenda_salvar_rascunho(p_id uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.agenda_edicao;
  v_data date;
  v_titulo text;
  v_sub text;
  v_el jsonb;
  v_n bigint;
  v_q jsonb;
  v_alt text[];
  v_cor integer;
  v_desc integer := 0;
  v_link text;
  v_ordem integer := 0;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_salvar', 60) then raise exception 'limite_acoes'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or octet_length(p_dados::text) > 250000 then raise exception 'dados_invalidos'; end if;
  select * into v from public.agenda_edicao e where e.id = p_id and e.estado = 'rascunho' for update;
  if not found then raise exception 'edicao_invalida'; end if;

  begin
    -- Apenas metadados. A lista deve corresponder à carga inteira desta edição.
    if p_dados ? 'fotos' then
      if jsonb_typeof(p_dados->'fotos') <> 'array' or jsonb_array_length(p_dados->'fotos') <>
         (select count(*) from private.agenda_foto where edicao_id=p_id) then
        raise exception 'dados_invalidos';
      end if;
      update private.agenda_foto f set ordem=(l.pos-1)::smallint, legenda=btrim(l.item->>'legenda'),
        incluir=(l.item->>'incluir')::boolean
      from jsonb_array_elements(p_dados->'fotos') with ordinality as l(item,pos)
      where f.edicao_id=p_id and f.id=(l.item->>'id')::uuid;
      get diagnostics v_n = row_count;
      if v_n <> jsonb_array_length(p_dados->'fotos') then raise exception 'dados_invalidos'; end if;
    end if;
    v_data := coalesce((p_dados ->> 'data')::date, v.data);
    v_titulo := coalesce(nullif(btrim(p_dados ->> 'titulo'), ''), v.titulo);
    v_sub := nullif(btrim(coalesce(p_dados ->> 'subtitulo', '')), '');
    if v_data < private.agenda_hoje() - 29 or v_data > private.agenda_hoje() + 1 then raise exception 'data_invalida'; end if;
    if jsonb_typeof(coalesce(p_dados -> 'blocos', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_dados -> 'itens', '[]'::jsonb)) <> 'array' then
      raise exception 'dados_invalidos';
    end if;
    if jsonb_array_length(coalesce(p_dados -> 'blocos', '[]'::jsonb)) > 60 or jsonb_array_length(coalesce(p_dados -> 'itens', '[]'::jsonb)) > 120 then
      raise exception 'dados_invalidos';
    end if;
    if v.tipo = 'especial' and jsonb_array_length(coalesce(p_dados -> 'itens', '[]'::jsonb)) > 0 then raise exception 'dados_invalidos'; end if;
    if v.tipo = 'especial' and nullif(p_dados -> 'quiz', 'null'::jsonb) is not null then raise exception 'dados_invalidos'; end if;

    update public.agenda_edicao
       set data = v_data, titulo = v_titulo, subtitulo = v_sub, atualizada_em = now(),
           expira_em = ((v_data + 30)::timestamp at time zone 'America/Sao_Paulo')
     where id = p_id;
    delete from public.agenda_bloco where edicao_id = p_id;
    delete from public.agenda_item where edicao_id = p_id;
    delete from public.agenda_quiz where edicao_id = p_id;

    for v_el, v_n in select e, n from jsonb_array_elements(coalesce(p_dados -> 'blocos', '[]'::jsonb)) with ordinality as t(e, n) loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'dados_invalidos'; end if;
      if (v.tipo = 'diaria') <> ((v_el ->> 'secao') = 'hoje') then raise exception 'dados_invalidos'; end if;
      insert into public.agenda_bloco (edicao_id, secao, ordem, tipo, conteudo)
      values (p_id, v_el ->> 'secao', v_n - 1, v_el ->> 'tipo', v_el -> 'conteudo');
    end loop;

    v_ordem := 0;
    for v_el in select e from jsonb_array_elements(coalesce(p_dados -> 'itens', '[]'::jsonb)) e loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'dados_invalidos'; end if;
      v_link := nullif(btrim(coalesce(v_el ->> 'link', '')), '');
      if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://nucleo\.grupocriar\.com\.br/[A-Za-z0-9._~:/?#@!$&''()*+,;=%\[\]-]*$') then
        v_link := null;
        v_desc := v_desc + 1;
      end if;
      insert into public.agenda_item (edicao_id, secao, ordem, titulo, fonte, resumo, link, destaque)
      values (p_id, v_el ->> 'secao', v_ordem, btrim(coalesce(v_el ->> 'titulo', '')),
              nullif(btrim(coalesce(v_el ->> 'fonte', '')), ''), nullif(btrim(coalesce(v_el ->> 'resumo', '')), ''),
              v_link, coalesce((v_el ->> 'destaque')::boolean, false));
      v_ordem := v_ordem + 1;
    end loop;

    v_q := nullif(p_dados -> 'quiz', 'null'::jsonb);
    if v_q is not null then
      if jsonb_typeof(v_q) <> 'object' or jsonb_typeof(v_q -> 'alternativas') is distinct from 'array' then raise exception 'dados_invalidos'; end if;
      select array_agg(btrim(a) order by n) into v_alt from jsonb_array_elements_text(v_q -> 'alternativas') with ordinality as t(a, n);
      v_cor := (v_q ->> 'correta')::integer;
      if v_cor is null or v_cor < 0 or v_cor >= cardinality(v_alt) then raise exception 'dados_invalidos'; end if;
      insert into public.agenda_quiz (edicao_id, pergunta, alternativas, explicacao)
      values (p_id, btrim(coalesce(v_q ->> 'pergunta', '')), v_alt, nullif(btrim(coalesce(v_q ->> 'explicacao', '')), ''));
      insert into public.agenda_quiz_gabarito (edicao_id, correta) values (p_id, v_cor);
    end if;
  exception
    when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow
         or not_null_violation or unique_violation or string_data_right_truncation or data_exception then
      raise exception 'dados_invalidos';
  end;
  return jsonb_build_object('links_descartados', v_desc);
end;
$$;

create or replace function public.agenda_publicar(p_id uuid, p_substituir boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.agenda_edicao;
  v_exist uuid;
  v_nitens integer;
  v_nblocos integer;
  v_texto text;
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_publicar', 10) then raise exception 'limite_acoes'; end if;
  select * into v from public.agenda_edicao e where e.id = p_id and e.estado = 'rascunho' for update;
  if not found then raise exception 'edicao_invalida'; end if;
  if v.data < private.agenda_hoje() - 29 or v.data > private.agenda_hoje() + 1 then raise exception 'data_invalida'; end if;
  if exists (select 1 from private.agenda_foto where edicao_id=p_id and incluir and btrim(legenda)='') then
    raise exception 'dados_invalidos';
  end if;
  select count(*) into v_nitens from public.agenda_item i where i.edicao_id = p_id;
  select count(*) into v_nblocos from public.agenda_bloco b where b.edicao_id = p_id;
  if (v.tipo = 'diaria' and v_nitens + v_nblocos = 0) or (v.tipo = 'especial' and v_nblocos = 0) then raise exception 'edicao_vazia'; end if;

  if v.tipo = 'diaria' then
    select e.id into v_exist from public.agenda_edicao e
     where e.tipo = 'diaria' and e.estado = 'publicada' and e.data = v.data for update;
    if found then
      if p_substituir is not true then raise exception 'data_ocupada'; end if;
      delete from private.agenda_foto where edicao_id=v_exist;
      delete from private.agenda_foto where edicao_id=p_id and not incluir;
      update private.agenda_foto set edicao_id=v_exist where edicao_id=p_id;
      delete from public.agenda_bloco where edicao_id = v_exist;
      delete from public.agenda_item where edicao_id = v_exist;
      delete from public.agenda_quiz where edicao_id = v_exist;
      update public.agenda_bloco set edicao_id = v_exist where edicao_id = p_id;
      update public.agenda_item set edicao_id = v_exist where edicao_id = p_id;
      -- O gabarito acompanha o quiz (FK com on update cascade).
      update public.agenda_quiz set edicao_id = v_exist where edicao_id = p_id;
      update public.agenda_edicao
         set titulo = v.titulo, subtitulo = v.subtitulo, publicada_por = v_uid, atualizada_em = now()
       where id = v_exist;
      if exists (select 1 from public.agenda_quiz q where q.edicao_id = v_exist) then
        -- Corrige as respostas já dadas contra o novo gabarito e ajusta os acertos de cada pessoa.
        with mudou as (
          update public.agenda_quiz_resposta r
             set correta = (r.escolhida = g.correta)
            from public.agenda_quiz_gabarito g
           where r.edicao_id = v_exist and g.edicao_id = v_exist and r.correta is distinct from (r.escolhida = g.correta)
          returning r.perfil_id, r.correta
        )
        update public.agenda_placar pl
           set acertos = greatest(0, pl.acertos + case when m.correta then 1 else -1 end)
          from mudou m where pl.perfil_id = m.perfil_id;
      else
        -- O quiz saiu da edição: as respostas dele deixam de existir e saem do placar.
        with apagou as (
          delete from public.agenda_quiz_resposta r where r.edicao_id = v_exist returning r.perfil_id, r.correta
        )
        update public.agenda_placar pl
           set respondidas = greatest(0, pl.respondidas - 1),
               acertos = greatest(0, pl.acertos - case when a.correta then 1 else 0 end)
          from apagou a where pl.perfil_id = a.perfil_id;
      end if;
      delete from public.agenda_edicao where id = p_id;
      perform private.agenda_criar_aviso(v_exist, v.tipo, v.data, v.titulo, v_uid);
      perform private.registrar_auditoria(v_uid, 'agenda_substituida', 'agenda', v_exist::text, null,
                                          jsonb_build_object('tipo', v.tipo, 'data', v.data));
      return jsonb_build_object('id', v_exist, 'substituida', true);
    end if;
  end if;

  delete from private.agenda_foto where edicao_id=p_id and not incluir;
  update public.agenda_edicao
     set estado = 'publicada', publicada_por = v_uid, publicada_em = now(), atualizada_em = now()
   where id = p_id;
  v_texto := case when v.tipo = 'diaria'
                  then 'Nova Agenda Diária: ' || to_char(v.data, 'DD/MM/YYYY')
                  else left('Nova Agenda Especial: ' || v.titulo, 300) end;
  insert into public.notificacao (destinatario_id, tipo, texto, agenda_id)
  select p.id, 'agenda', v_texto, p_id from public.perfil p where p.status = 'ativo' and p.id <> v_uid;
  perform private.agenda_criar_aviso(p_id, v.tipo, v.data, v.titulo, v_uid);
  perform private.registrar_auditoria(v_uid, 'agenda_publicada', 'agenda', p_id::text, null,
                                      jsonb_build_object('tipo', v.tipo, 'data', v.data));
  return jsonb_build_object('id', p_id, 'substituida', false);
end;
$$;

commit;
