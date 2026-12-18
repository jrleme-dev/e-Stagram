-- Recuperação de senha liberada pelo admin (ticket 46). Sem e-mail: o membro pede ajuda ao admin, que gera no painel
-- um código de 6 dígitos de uso único (vale 30 minutos). O membro informa @usuário, código e a senha nova (Edge
-- Function "redefinir-senha"). Só o hash do código fica no banco; 5 tentativas erradas bloqueiam o código.
-- A tabela fica fechada (RLS sem política, sem grants): só funções security definer mexem nela.

create table public.senha_codigo (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfil (id) on delete cascade,
  codigo_hash bytea not null,
  criado_por uuid references public.perfil (id) on delete set null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 minutes',
  usado_em timestamptz,
  tentativas smallint not null default 0 check (tentativas >= 0)
);
alter table public.senha_codigo enable row level security;
revoke all on public.senha_codigo from anon, authenticated;
-- No máximo um código ativo por pessoa.
create unique index senha_codigo_ativo_idx on public.senha_codigo (perfil_id) where usado_em is null;
create index senha_codigo_criado_por_idx on public.senha_codigo (criado_por) where criado_por is not null;

-- Hash do código preso à pessoa (o mesmo número em outra conta dá outro hash).
create function private.hash_codigo_senha(p_perfil uuid, p_codigo text) returns bytea
language sql immutable set search_path = '' as $$
  select extensions.digest(p_perfil::text || ':' || p_codigo, 'sha256');
$$;

-- Admin (com 2FA): gera o código. Devolve o código em texto uma única vez; nunca fica salvo nem vai para a auditoria.
create function public.admin_liberar_troca_senha(p_perfil uuid, p_motivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.perfil; v_mot text; v_codigo text;
begin
  perform private.exigir_admin();
  v_mot := private.motivo_ok(p_motivo);
  if not private.consumir_limite('admin_liberar_senha', 20, 3600) then raise exception 'limite_acoes'; end if;
  v := private.alvo_admin(p_perfil, auth.uid());
  if v.status <> 'ativo' then raise exception 'estado_invalido'; end if;
  -- Limpeza preguiçosa e troca do código anterior.
  delete from public.senha_codigo where perfil_id = p_perfil and (usado_em is null or criado_em < now() - interval '7 days');
  v_codigo := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.senha_codigo (perfil_id, codigo_hash, criado_por)
  values (p_perfil, private.hash_codigo_senha(p_perfil, v_codigo), auth.uid());
  perform private.registrar_auditoria(auth.uid(), 'troca_senha_liberada', 'perfil', p_perfil::text, v_mot,
                                      jsonb_build_object('validade_min', 30));
  return v_codigo;
end;
$$;

-- Servidor (Edge Function): confere @usuário + código. Devolve o id da pessoa ou null (resposta única para usuário
-- inexistente, sem código, código errado, vencido ou bloqueado). Erro de código conta tentativa; na 5ª, bloqueia.
create function public.verificar_codigo_troca_senha(p_usuario text, p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v public.senha_codigo;
begin
  if p_usuario is null or p_codigo is null or p_usuario !~ '^[a-z0-9_.]{3,30}$' or p_codigo !~ '^[0-9]{6}$' then return null; end if;
  select p.id into v_id from public.perfil p where p.usuario = p_usuario and p.status = 'ativo' and p.papel = 'membro';
  if v_id is null then return null; end if;
  select * into v from public.senha_codigo
   where perfil_id = v_id and usado_em is null and expira_em > now() and tentativas < 5 for update;
  if not found then return null; end if;
  if v.codigo_hash = private.hash_codigo_senha(v_id, p_codigo) then return v_id; end if;
  update public.senha_codigo set tentativas = tentativas + 1 where id = v.id;
  return null;
end;
$$;

-- Servidor: depois de gravar a senha no Auth, gasta o código, derruba todas as sessões e registra na auditoria.
create function public.concluir_troca_senha(p_perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.senha_codigo set usado_em = now() where perfil_id = p_perfil and usado_em is null;
  delete from auth.sessions where user_id = p_perfil;
  delete from auth.refresh_tokens where user_id = p_perfil::text;
  perform private.registrar_auditoria(p_perfil, 'senha_redefinida_por_codigo', 'perfil', p_perfil::text, null, '{}'::jsonb);
end;
$$;

revoke all on function
  public.admin_liberar_troca_senha(uuid, text), public.verificar_codigo_troca_senha(text, text), public.concluir_troca_senha(uuid),
  private.hash_codigo_senha(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_liberar_troca_senha(uuid, text) to authenticated;
grant execute on function public.verificar_codigo_troca_senha(text, text), public.concluir_troca_senha(uuid) to service_role;
