-- Tickets de sugestão e de problema (pedido do dono em 16/12/2026): botão flutuante no web; o admin triagem em /admin/tickets.
-- Segurança: tabela com RLS e SEM política nem grant (leitura e escrita só pelas funções abaixo, security definer com
-- search_path vazio e validação do chamador dentro). Cada pessoa só lê os próprios tickets (sem IDOR); só o admin com 2FA
-- lista todos. Limites no banco: 5 tickets por hora e no máximo 20 abertos por pessoa. A "página" é só um caminho do
-- app (validado por padrão), nunca URL completa nem dado pessoal. Mudanças do admin vão para log_auditoria.

create type public.tipo_ticket as enum ('sugestao', 'bug');
create type public.status_ticket as enum ('aberto', 'em_analise', 'resolvido', 'descartado');

create table public.ticket (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references public.perfil (id) on delete cascade,
  tipo public.tipo_ticket not null,
  titulo text not null check (char_length(titulo) between 3 and 100),
  descricao text not null check (char_length(descricao) between 10 and 2000),
  pagina text check (pagina is null or (char_length(pagina) <= 200 and pagina ~ '^/[A-Za-z0-9/_.@~%-]*$')),
  status public.status_ticket not null default 'aberto',
  nota_admin text check (nota_admin is null or char_length(nota_admin) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index ticket_autor_idx on public.ticket (autor_id, criado_em desc, id desc);
create index ticket_status_idx on public.ticket (status, criado_em desc, id desc);

alter table public.ticket enable row level security;
revoke all on public.ticket from public, anon, authenticated;

-- Abrir um ticket (membro ativo). Devolve o id.
create function public.abrir_ticket(p_tipo public.tipo_ticket, p_titulo text, p_descricao text, p_pagina text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_titulo text := btrim(regexp_replace(coalesce(p_titulo, ''), '\s+', ' ', 'g'));
  v_desc text := private.normalizar_texto_post(p_descricao);
  v_pagina text := p_pagina;
  v_id uuid;
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_tipo is null then
    raise exception 'ticket_invalido';
  end if;
  if char_length(v_titulo) not between 3 and 100 or v_titulo ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
     or char_length(v_desc) not between 10 and 2000 or v_desc ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'texto_invalido';
  end if;
  -- A página é só contexto: se não for um caminho simples do app, descarta em vez de recusar o ticket.
  if v_pagina is not null and (char_length(v_pagina) > 200 or v_pagina !~ '^/[A-Za-z0-9/_.@~%-]*$') then
    v_pagina := null;
  end if;
  if (select count(*) from public.ticket t where t.autor_id = v_uid and t.status in ('aberto', 'em_analise')) >= 20
     or not private.consumir_limite('ticket', 5, 3600) then
    raise exception 'limite_tickets';
  end if;
  insert into public.ticket (autor_id, tipo, titulo, descricao, pagina)
  values (v_uid, p_tipo, v_titulo, v_desc, v_pagina)
  returning id into v_id;
  return v_id;
end;
$$;

-- Os tickets da própria pessoa, com a situação e a nota do admin.
create function public.meus_tickets(p_limite integer default 20)
returns table (id uuid, tipo public.tipo_ticket, titulo text, status public.status_ticket, nota_admin text, criado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
    select t.id, t.tipo, t.titulo, t.status, t.nota_admin, t.criado_em
      from public.ticket t
     where t.autor_id = auth.uid()
     order by t.criado_em desc, t.id desc
     limit least(greatest(coalesce(p_limite, 20), 1), 50);
end;
$$;

-- Admin (com 2FA): fila de tickets, mais novos primeiro, paginada por cursor. Não devolve e-mail.
create function public.admin_listar_tickets(
  p_status public.status_ticket default null, p_cursor_em timestamptz default null, p_cursor_id uuid default null, p_limite integer default 30)
returns table (id uuid, tipo public.tipo_ticket, titulo text, descricao text, pagina text, status public.status_ticket, nota_admin text,
               criado_em timestamptz, autor_usuario text, autor_nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return query
    select t.id, t.tipo, t.titulo, t.descricao, t.pagina, t.status, t.nota_admin, t.criado_em, p.usuario::text, p.nome
      from public.ticket t
      join public.perfil p on p.id = t.autor_id
     where (p_status is null or t.status = p_status)
       and (p_cursor_em is null or (t.criado_em, t.id) < (p_cursor_em, p_cursor_id))
     order by t.criado_em desc, t.id desc
     limit least(greatest(coalesce(p_limite, 30), 1), 100);
end;
$$;

-- Admin (com 2FA): muda a situação e, se quiser, a nota que a pessoa vê. Fica em log_auditoria.
create function public.admin_atualizar_ticket(p_id uuid, p_status public.status_ticket, p_nota text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_antes public.status_ticket;
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  perform private.exigir_admin();
  if p_id is null or p_status is null then
    raise exception 'ticket_invalido';
  end if;
  if v_nota is not null and (char_length(v_nota) > 500 or v_nota ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') then
    raise exception 'texto_invalido';
  end if;
  select t.status into v_antes from public.ticket t where t.id = p_id for update;
  if not found then
    raise exception 'ticket_nao_encontrado';
  end if;
  update public.ticket set status = p_status, nota_admin = coalesce(v_nota, nota_admin), atualizado_em = now() where id = p_id;
  perform private.registrar_auditoria(auth.uid(), 'ticket_atualizado', 'ticket', p_id::text, null,
    jsonb_build_object('de', v_antes, 'para', p_status));
end;
$$;

revoke all on function public.abrir_ticket(public.tipo_ticket, text, text, text), public.meus_tickets(integer),
  public.admin_listar_tickets(public.status_ticket, timestamptz, uuid, integer), public.admin_atualizar_ticket(uuid, public.status_ticket, text)
  from public, anon;
grant execute on function public.abrir_ticket(public.tipo_ticket, text, text, text), public.meus_tickets(integer),
  public.admin_listar_tickets(public.status_ticket, timestamptz, uuid, integer), public.admin_atualizar_ticket(uuid, public.status_ticket, text)
  to authenticated;
