-- Ticket 52: aviso da Agenda no feed Geral.
-- Quando uma Agenda (Diária ou Especial) é publicada para hoje ou amanhã, nasce um post simples do sistema, ligado à edição.
-- O post aparece só no Geral (e no detalhe), enquanto a data da edição não passou; ninguém o edita nem o apaga sozinho
-- (a moderação remove o post; excluir a edição leva o post junto). Tabela, RLS e permissões não mudam; o que muda é o
-- feed (coluna nova "agenda" no fim) e agenda_publicar.

alter table public.post add column agenda_id uuid unique references public.agenda_edicao (id) on delete cascade;

-- O post de aviso não é editado nem apagado pelo autor: o texto, o autor e a ligação ficam como o banco gravou.
create function private.post_agenda_protegido() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.texto is distinct from old.texto or new.removido_em is distinct from old.removido_em
     or new.agenda_id is distinct from old.agenda_id or new.autor_id is distinct from old.autor_id then
    raise exception 'post_de_agenda';
  end if;
  return new;
end;
$$;
create trigger post_agenda_protegido before update on public.post
  for each row when (old.agenda_id is not null) execute function private.post_agenda_protegido();

-- Dados do aviso para o feed: só de edição publicada e vigente; no Geral, só até o fim do dia da edição. Só membro ativo lê.
create function private.agenda_aviso(p_edicao uuid, p_aba text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'tipo', e.tipo, 'data', e.data, 'titulo', e.titulo)
    from public.agenda_edicao e
   where e.id = p_edicao and e.estado = 'publicada' and e.expira_em > now()
     and (select private.membro_ativo())
     and (p_aba = 'detalhe' or (p_aba = 'geral' and e.data >= private.agenda_hoje()));
$$;
revoke all on function private.agenda_aviso(uuid, text) from public, anon;
grant execute on function private.agenda_aviso(uuid, text) to authenticated;

-- Cria o aviso (uma vez por edição). Edição de dia que já passou (reposição retroativa) não vira notícia.
create function private.agenda_criar_aviso(p_edicao uuid, p_tipo text, p_data date, p_titulo text, p_autor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_data < private.agenda_hoje() then return; end if;
  insert into public.post (autor_id, texto, agenda_id)
  values (p_autor,
          left(case when p_tipo = 'diaria' then 'Agenda Diária de ' || to_char(p_data, 'DD/MM/YYYY')
                    else 'Agenda Especial: ' || p_titulo end, 280),
          p_edicao)
  on conflict (agenda_id) do nothing;
end;
$$;
revoke all on function private.agenda_criar_aviso(uuid, text, date, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Publicar a Agenda cria o aviso (igual à versão anterior, mais a chamada marcada)
-- ---------------------------------------------------------------------------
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
  select count(*) into v_nitens from public.agenda_item i where i.edicao_id = p_id;
  select count(*) into v_nblocos from public.agenda_bloco b where b.edicao_id = p_id;
  if (v.tipo = 'diaria' and v_nitens + v_nblocos = 0) or (v.tipo = 'especial' and v_nblocos = 0) then raise exception 'edicao_vazia'; end if;

  if v.tipo = 'diaria' then
    select e.id into v_exist from public.agenda_edicao e
     where e.tipo = 'diaria' and e.estado = 'publicada' and e.data = v.data for update;
    if found then
      if p_substituir is not true then raise exception 'data_ocupada'; end if;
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

-- ---------------------------------------------------------------------------
-- Feed: coluna nova "agenda" (igual ao feed de Eventos, mais o aviso da Agenda)
-- ---------------------------------------------------------------------------
drop function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer);
create function public.feed_posts(
  p_aba text,
  p_autor uuid default null,
  p_post_id uuid default null,
  p_cursor_em timestamptz default null,
  p_cursor_id uuid default null,
  p_limite integer default 20
)
returns table (
  id uuid, texto text, criado_em timestamptz, editado_em timestamptz,
  autor_id uuid, autor_usuario text, autor_nome text, autor_cargo text, autor_setor text, autor_avatar_path text,
  imagens jsonb, eh_meu boolean, curtidas integer, comentarios integer, eu_curti boolean, evento jsonb, agenda jsonb
)
language sql stable security invoker set search_path = '' as $$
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
         ag.j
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

-- Contagem de "posts novos": o aviso da Agenda só conta no Geral e enquanto está no feed.
create or replace function public.posts_novos(p_aba text, p_desde timestamptz)
returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from (
    select 1
      from public.post p
      left join public.evento ev on ev.id = p.evento_id
     where p.removido_em is null
       and p.criado_em > p_desde
       and p.autor_id <> (select auth.uid())
       and (p.evento_id is null or (p_aba = 'geral' and ev.no_feed_ate > now()))
       and (p.agenda_id is null or (p_aba = 'geral' and private.agenda_aviso(p.agenda_id, 'geral') is not null))
       and case p_aba
             when 'geral' then true
             when 'seguindo' then exists (select 1 from public.seguidor s
                                           where s.seguidor_id = (select auth.uid()) and s.seguido_id = p.autor_id)
             else false
           end
     limit 99
  ) t;
$$;

-- Moderação de post: o aviso da Agenda é removido sozinho (a edição fica); evento segue como antes.
create or replace function private.moderar_remover_post(p_post uuid, p_admin uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_autor uuid; v_evento uuid; v_titulo text; v_agenda uuid;
begin
  select p.evento_id, p.agenda_id into v_evento, v_agenda from public.post p where p.id = p_post and p.removido_em is null;
  -- Aviso da Agenda: o post é do sistema; some de vez (a edição continua). Quem o publicou não é notificado.
  if v_agenda is not null then
    delete from public.post where id = p_post;
    perform private.registrar_auditoria(p_admin, 'post_removido_admin', 'post', p_post::text, p_motivo,
                                        jsonb_build_object('agenda', v_agenda, 'via', 'aviso_agenda'));
    return true;
  end if;
  if v_evento is not null then
    select e.criado_por, e.titulo into v_autor, v_titulo from public.evento e where e.id = v_evento;
    delete from public.evento where id = v_evento;
    if v_autor is not null then
      insert into public.notificacao (destinatario_id, tipo, texto)
      values (v_autor, 'moderacao', left('Um evento seu foi removido pela administração. Motivo: ' || p_motivo, 300));
    end if;
    perform private.registrar_auditoria(p_admin, 'evento_removido', 'evento', v_evento::text, p_motivo,
                                        jsonb_build_object('titulo', v_titulo, 'criado_por', v_autor, 'via', 'denuncia'));
    return true;
  end if;
  update public.post set removido_em = now(), removido_por = p_admin
   where id = p_post and removido_em is null returning autor_id into v_autor;
  if not found then return false; end if;
  insert into public.notificacao (destinatario_id, tipo, texto)
  values (v_autor, 'moderacao', left('Um post seu foi removido pela administração. Motivo: ' || p_motivo, 300));
  perform private.registrar_auditoria(p_admin, 'post_removido_admin', 'post', p_post::text, p_motivo,
                                      jsonb_build_object('autor', v_autor));
  return true;
end;
$$;

revoke all on function private.post_agenda_protegido() from public, anon, authenticated;
revoke all on function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz) from public, anon;
grant execute on function public.feed_posts(text, uuid, uuid, timestamptz, uuid, integer), public.posts_novos(text, timestamptz) to authenticated;
