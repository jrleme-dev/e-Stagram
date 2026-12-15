-- O servidor de autenticação (GoTrue) regrava raw_user_meta_data logo após o insert, devolvendo o token do convite
-- que o gatilho BEFORE INSERT tinha removido. Este gatilho BEFORE UPDATE garante que o token (e o id do convite)
-- nunca fiquem em auth.users nem no JWT (user_metadata).
create or replace function private.cadastro_limpar_metadados()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ? 'convite' or new.raw_user_meta_data ? 'convite_id' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'convite' - 'convite_id';
  end if;
  return new;
end;
$$;

revoke all on function private.cadastro_limpar_metadados() from public, anon, authenticated;

create trigger cadastro_limpar_metadados
  before update on auth.users
  for each row execute function private.cadastro_limpar_metadados();

-- Limpa o que já foi gravado (tokens já consumidos).
update auth.users
   set raw_user_meta_data = raw_user_meta_data - 'convite' - 'convite_id'
 where raw_user_meta_data ? 'convite' or raw_user_meta_data ? 'convite_id';
