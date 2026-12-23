-- Ticket 58: entrar pelo e-mail OU pelo @usuário. O e-mail é dado privado (só o admin vê), então o banco nunca o entrega a
-- quem não provou a senha: `email_do_login(@usuario, senha)` confere a senha (bcrypt, o mesmo hash do Auth) e só então devolve o
-- e-mail da própria conta; o cliente entra com ele pelo caminho normal do Auth (2FA, confirmação de e-mail e bloqueios seguem valendo).
-- Usuário inexistente, senha errada e bloqueio devolvem a mesma coisa (nulo), com tempo parecido (hash fictício do mesmo custo).
-- Limite: 10 erros por @usuário em 15 minutos (conta existente); depois disso a função devolve nulo até a janela passar.
-- O login por e-mail continua funcionando durante o bloqueio.

create table private.login_tentativa (
  usuario text primary key check (char_length(usuario) between 3 and 30),
  falhas integer not null default 1 check (falhas >= 1),
  desde timestamptz not null default now()
);
alter table private.login_tentativa enable row level security;
revoke all on private.login_tentativa from public, anon, authenticated;
create index login_tentativa_desde_idx on private.login_tentativa (desde);

create function public.email_do_login(p_usuario text, p_senha text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario text := regexp_replace(lower(btrim(coalesce(p_usuario, ''))), '^@', '');
  v_hash text;
  v_email text;
  v_falhas integer;
  -- Hash bcrypt (custo 10, como os do Auth) de um valor descartável: serve só para gastar o mesmo tempo quando a conta não existe.
  c_fantasma constant text := '$2a$10$Yv5360WDEIPsLvlP691EUO2Vj6hP.wY2u0CJNPI1F9/03wfUbsvbm';
begin
  if v_usuario !~ '^[a-z0-9_.]{3,30}$' or p_senha is null or p_senha = '' or char_length(p_senha) > 200 then
    return null;
  end if;

  delete from private.login_tentativa where desde < now() - interval '15 minutes';
  select t.falhas into v_falhas from private.login_tentativa t where t.usuario = v_usuario;
  if coalesce(v_falhas, 0) >= 10 then return null; end if;

  select u.encrypted_password, u.email into v_hash, v_email
    from public.perfil p join auth.users u on u.id = p.id
   where p.usuario = v_usuario;

  if v_hash is not null and v_hash <> '' and extensions.crypt(p_senha, v_hash) = v_hash then
    delete from private.login_tentativa where usuario = v_usuario;
    return v_email;
  end if;

  perform extensions.crypt(p_senha, c_fantasma);
  -- Só contas que existem entram na tabela (o tamanho dela fica limitado ao número de membros).
  if v_hash is not null then
    insert into private.login_tentativa as t (usuario) values (v_usuario)
    on conflict (usuario) do update set falhas = t.falhas + 1;
  end if;
  return null;
end;
$$;
revoke all on function public.email_do_login(text, text) from public;
grant execute on function public.email_do_login(text, text) to anon, authenticated;
