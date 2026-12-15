-- Ticket 00/02: base do banco. Extensões, schema privado e privilégios padrão restritivos.
-- Regra do projeto: nada é exposto por padrão. Cada tabela e função recebe grants explícitos.

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Objetos novos em public não ficam acessíveis a anon/authenticated sem grant explícito.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- Mantém atualizado_em sempre coerente, sem confiar no cliente.
create or replace function private.definir_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
