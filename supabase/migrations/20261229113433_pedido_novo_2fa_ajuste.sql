create or replace function public.admin_usar_codigo_recuperacao(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_norm text; v_est private.mfa_recuperacao_estado; v_id uuid; v_sessao uuid; v_resto integer;
begin
  if v_uid is null or not exists (select 1 from public.perfil p where p.id = v_uid and p.status = 'ativo' and p.papel = 'admin') then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then return 'sem_2fa'; end if;
  insert into private.mfa_recuperacao_estado (perfil_id) values (v_uid) on conflict (perfil_id) do nothing;
  select * into v_est from private.mfa_recuperacao_estado where perfil_id = v_uid for update;
  if v_est.bloqueado_ate is not null and v_est.bloqueado_ate > now() then return 'bloqueado'; end if;

  v_norm := private.normalizar_codigo_recuperacao(p_codigo);
  v_id := null;
  if v_norm ~ '^[A-Z2-9]{10}$' then
    update private.mfa_codigo_recuperacao set usado_em = now()
     where id = (select c.id from private.mfa_codigo_recuperacao c
                  where c.perfil_id = v_uid and c.usado_em is null and c.codigo_hash = private.hash_codigo_senha(v_uid, v_norm))
       and usado_em is null
    returning id into v_id;
  end if;

  if v_id is null then
    if v_est.erros + 1 >= 5 then
      update private.mfa_recuperacao_estado set erros = 0, bloqueado_ate = now() + interval '15 minutes' where perfil_id = v_uid;
      perform private.registrar_auditoria(v_uid, 'mfa_recuperacao_bloqueada', 'perfil', v_uid::text, null, jsonb_build_object('minutos', 15));
      return 'bloqueado';
    end if;
    update private.mfa_recuperacao_estado set erros = erros + 1 where perfil_id = v_uid;
    return 'invalido';
  end if;

  update private.mfa_recuperacao_estado set erros = 0, bloqueado_ate = null where perfil_id = v_uid;
  select count(*)::integer into v_resto from private.mfa_codigo_recuperacao where perfil_id = v_uid and usado_em is null;
  delete from private.mfa_codigo_recuperacao where perfil_id = v_uid and usado_em is null;
  delete from auth.mfa_factors where user_id = v_uid;
  begin
    v_sessao := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
  exception when others then v_sessao := null;
  end;
  delete from auth.refresh_tokens where user_id = v_uid::text and (v_sessao is null or session_id is distinct from v_sessao);
  delete from auth.sessions where user_id = v_uid and (v_sessao is null or id <> v_sessao);
  perform private.registrar_auditoria(v_uid, 'mfa_recuperado', 'perfil', v_uid::text, null,
                                      jsonb_build_object('codigos_restantes_invalidados', v_resto));
  return 'ok';
end;
$$;
