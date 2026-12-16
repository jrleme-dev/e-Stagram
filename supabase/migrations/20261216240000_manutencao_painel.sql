-- Ticket 35: interruptor de manutenção no menu Administração.
-- Hoje a manutenção só liga por variável de ambiente (MANUTENCAO=1 na Vercel + redeploy). Esta migration cria o estado
-- no banco para o administrador ligar e desligar pelo painel, sem redeploy e sem nenhum token da Vercel dentro do app.
-- Continua valendo a variável de ambiente como chave de emergência (liga mesmo com o banco fora do ar).
--
-- Desenho de segurança:
--   * a tabela é fechada (RLS ligada, sem política, sem grant): tudo passa por funções;
--   * status_manutencao() é pública (o proxy e o app Android precisam saber, sem sessão) e devolve só um boolean, o mesmo
--     dado que /api/status já expõe;
--   * quem liga/desliga é só o administrador com 2FA (private.exigir_admin), com motivo obrigatório, e a ação vai para a
--     log_auditoria (imutável).

create table public.manutencao_estado (
  id boolean primary key default true check (id),   -- uma única linha
  ativa boolean not null default false,
  alterado_em timestamptz not null default now(),
  alterado_por uuid                                   -- sem FK: o registro sobrevive à exclusão do administrador
);
alter table public.manutencao_estado enable row level security;
revoke all on table public.manutencao_estado from public, anon, authenticated;
insert into public.manutencao_estado (id) values (true);

create function public.status_manutencao() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.ativa from public.manutencao_estado m where m.id), false);
$$;

create function public.admin_estado_manutencao()
returns table (ativa boolean, alterado_em timestamptz, alterado_por_usuario text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return query
    select m.ativa, m.alterado_em, p.usuario
      from public.manutencao_estado m
      left join public.perfil p on p.id = m.alterado_por
     where m.id;
end;
$$;

create function public.admin_definir_manutencao(p_ativa boolean, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_mot text; v_antes boolean;
begin
  perform private.exigir_admin();
  if p_ativa is null then raise exception 'acao_invalida'; end if;
  v_mot := private.motivo_ok(p_motivo);
  select m.ativa into v_antes from public.manutencao_estado m where m.id for update;
  if v_antes is not distinct from p_ativa then raise exception 'estado_invalido'; end if;
  update public.manutencao_estado
     set ativa = p_ativa, alterado_em = now(), alterado_por = auth.uid()
   where id;
  perform private.registrar_auditoria(
    auth.uid(), case when p_ativa then 'manutencao_ativada' else 'manutencao_desativada' end,
    'sistema', 'manutencao', v_mot, jsonb_build_object('estado_anterior', v_antes));
end;
$$;

revoke all on function public.status_manutencao(), public.admin_estado_manutencao(), public.admin_definir_manutencao(boolean, text)
  from public, anon, authenticated;
grant execute on function public.status_manutencao() to anon, authenticated;
grant execute on function public.admin_estado_manutencao(), public.admin_definir_manutencao(boolean, text) to authenticated;
