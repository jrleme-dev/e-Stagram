-- Presença: bolinha verde (online) e cinza (offline). Online = batimento nos últimos 2 minutos.
-- Privacidade: cada pessoa pode ocultar a própria presença (aparece sempre offline para os outros). Padrão: mostrar.
create table public.presenca (
  perfil_id uuid primary key references public.perfil (id) on delete cascade,
  visto_em timestamptz not null default now(),
  mostrar boolean not null default true
);
alter table public.presenca enable row level security;
revoke all on public.presenca from public, anon, authenticated;
-- Sem política: só as funções abaixo (security definer) leem ou escrevem.

-- Batimento do app aberto. Só grava se passou 20 s do último (evita escrita em excesso).
create function public.registrar_presenca()
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  insert into public.presenca (perfil_id, visto_em) values (v_uid, now())
  on conflict (perfil_id) do update set visto_em = now()
  where public.presenca.visto_em < now() - interval '20 seconds';
end;
$$;

create function public.definir_mostrar_presenca(p_mostrar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_mostrar is null then raise exception 'pedido_invalido'; end if;
  insert into public.presenca (perfil_id, visto_em, mostrar) values (v_uid, now(), p_mostrar)
  on conflict (perfil_id) do update set mostrar = p_mostrar;
end;
$$;

create function public.minha_config_presenca()
returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return coalesce((select mostrar from public.presenca where perfil_id = auth.uid()), true);
end;
$$;

-- Quais destes perfis estão online agora (só devolve os online que não ocultaram; o resto é offline).
create function public.presencas_online(p_ids uuid[])
returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.membro_ativo() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) > 100 then raise exception 'pedido_invalido'; end if;
  return query
    select x.perfil_id
      from public.presenca x
      join public.perfil p on p.id = x.perfil_id and p.status = 'ativo'
     where x.perfil_id = any (p_ids) and x.mostrar and x.visto_em > now() - interval '2 minutes';
end;
$$;

revoke all on function public.registrar_presenca(), public.definir_mostrar_presenca(boolean), public.minha_config_presenca(),
  public.presencas_online(uuid[]) from public, anon;
grant execute on function public.registrar_presenca(), public.definir_mostrar_presenca(boolean), public.minha_config_presenca(),
  public.presencas_online(uuid[]) to authenticated;
