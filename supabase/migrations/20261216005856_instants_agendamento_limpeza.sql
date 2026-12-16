-- Limpeza automática dos Instants: pg_cron chama, a cada 15 min, a Edge Function "limpar-instants" via pg_net.
-- O token que autentica a chamada é gerado AQUI, dentro do banco (Vault), e nunca passa pelo chat nem pelo repositório.
-- A função confere o token chamando verificar_token_limpeza (só service_role executa).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'limpeza_instants_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'limpeza_instants_token', 'Token do job de limpeza dos Instants');
  end if;
end $$;

create function public.verificar_token_limpeza(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_token is not null and exists (
    select 1 from vault.decrypted_secrets s
     where s.name = 'limpeza_instants_token' and s.decrypted_secret = p_token), false);
$$;
revoke all on function public.verificar_token_limpeza(text) from public, anon, authenticated;
grant execute on function public.verificar_token_limpeza(text) to service_role;

-- Sem a URL no Vault (segredo "limpeza_instants_url", definido por ambiente), o job não faz nada.
create function private.disparar_limpeza_instants() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_token text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'limpeza_instants_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'limpeza_instants_token';
  if v_url is null or v_token is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000);
end;
$$;
revoke all on function private.disparar_limpeza_instants() from public, anon, authenticated;

select cron.schedule('limpar-instants', '*/15 * * * *', 'select private.disparar_limpeza_instants()');
