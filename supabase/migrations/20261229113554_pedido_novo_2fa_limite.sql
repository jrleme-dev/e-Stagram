create or replace function public.solicitar_novo_2fa() returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.perfil; v_id uuid;
begin
  if v_uid is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into v from public.perfil where id = v_uid and status = 'ativo' and papel = 'membro' and anonimizado_em is null;
  if not found then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then return 'sem_2fa'; end if;
  if exists (select 1 from public.mfa_pedido where perfil_id = v_uid and atendido_em is null) then return 'ja_aberto'; end if;
  if (select count(*) from public.mfa_pedido where perfil_id = v_uid and criado_em > now() - interval '24 hours') >= 3 then return 'limite'; end if;
  insert into public.mfa_pedido (perfil_id) values (v_uid)
  on conflict (perfil_id) where atendido_em is null do nothing
  returning id into v_id;
  if v_id is null then return 'ja_aberto'; end if;
  insert into public.notificacao (destinatario_id, tipo, ator_id, texto)
  select a.id, 'moderacao', v_uid, 'Pediu um novo cadastro do 2FA (perdeu o aplicativo). Abra Administração, Membros.'
    from public.perfil a where a.papel = 'admin' and a.status = 'ativo';
  return 'enviado';
end;
$$;
