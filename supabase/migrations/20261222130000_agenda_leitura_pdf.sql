-- Ticket 49b: leitura automática do PDF da Agenda.
-- A leitura em si é feita no servidor web (sem IA, sem chave, sem rede). O banco só decide quem pode e quantas vezes:
-- só editor/admin, no máximo 10 leituras por hora por pessoa, e cada leitura fica na auditoria (sem nome de arquivo
-- nem conteúdo, só o tamanho). Nada aqui grava conteúdo da edição: o rascunho continua nascendo pelas funções de 49a.
create function public.agenda_reservar_leitura_pdf(p_bytes integer default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.agenda_exigir_editor();
  if not private.consumir_limite('agenda_leitura_pdf', 10, 3600) then raise exception 'limite_acoes'; end if;
  perform private.registrar_auditoria(auth.uid(), 'agenda_pdf_lido', 'agenda', 'leitura_pdf', null,
                                      jsonb_build_object('bytes', least(greatest(coalesce(p_bytes, 0), 0), 10485760)));
end;
$$;

revoke all on function public.agenda_reservar_leitura_pdf(integer) from public, anon;
grant execute on function public.agenda_reservar_leitura_pdf(integer) to authenticated;
