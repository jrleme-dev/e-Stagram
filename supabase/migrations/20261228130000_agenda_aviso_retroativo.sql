-- Ticket 66: o aviso da Agenda no feed Geral também nasce para edição de data passada (reposição retroativa).
-- Antes, data passada não gerava post. Agora todo publicar cria o aviso (um por edição, igual ao ticket 52) e o Geral o mostra
-- até o fim do dia da data da edição OU, se for mais tarde, do dia da última publicação ou troca ("Substituir"), em
-- America/Sao_Paulo. Publicar de novo ou trocar o conteúdo traz o aviso de volta ao Geral naquele dia, sem duplicar o post.
-- Só mudam duas funções privadas (corpo); tabela, RLS, grants e o feed não mudam. O detalhe continua mostrando o aviso sempre.

create or replace function private.agenda_aviso(p_edicao uuid, p_aba text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'tipo', e.tipo, 'data', e.data, 'titulo', e.titulo)
    from public.agenda_edicao e
   where e.id = p_edicao and e.estado = 'publicada' and e.expira_em > now()
     and (select private.membro_ativo())
     and (p_aba = 'detalhe'
          or (p_aba = 'geral' and greatest(e.data, (e.atualizada_em at time zone 'America/Sao_Paulo')::date) >= private.agenda_hoje()));
$$;

create or replace function private.agenda_criar_aviso(p_edicao uuid, p_tipo text, p_data date, p_titulo text, p_autor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.post (autor_id, texto, agenda_id)
  values (p_autor,
          left(case when p_tipo = 'diaria' then 'Agenda Diária de ' || to_char(p_data, 'DD/MM/YYYY')
                    else 'Agenda Especial: ' || p_titulo end, 280),
          p_edicao)
  on conflict (agenda_id) do nothing;
end;
$$;

-- Edições já publicadas ou trocadas hoje (sem aviso porque eram de data passada) ganham o aviso agora.
insert into public.post (autor_id, texto, agenda_id)
select e.publicada_por,
       left(case when e.tipo = 'diaria' then 'Agenda Diária de ' || to_char(e.data, 'DD/MM/YYYY')
                 else 'Agenda Especial: ' || e.titulo end, 280),
       e.id
  from public.agenda_edicao e
 where e.estado = 'publicada' and e.publicada_por is not null and e.expira_em > now()
   and (e.atualizada_em at time zone 'America/Sao_Paulo')::date = private.agenda_hoje()
on conflict (agenda_id) do nothing;
