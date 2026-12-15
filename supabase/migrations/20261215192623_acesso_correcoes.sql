-- Ticket 02, correções achadas pelos testes e pelo advisor de performance.

-- Com search_path vazio o operador do citext não é encontrado e a comparação vira texto, sensível a
-- maiúsculas. O e-mail do cadastro agora é normalizado explicitamente nos dois lados.
create or replace function private.cadastro_validar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_token text := v_meta ->> 'convite';
  v_convite public.convite;
  v_usuario text := lower(btrim(coalesce(v_meta ->> 'usuario', '')));
  v_nome text := btrim(coalesce(v_meta ->> 'nome', ''));
  v_motivo text;
begin
  if v_token is null or char_length(v_token) not between 20 and 100 or new.email is null then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  select * into v_convite from public.convite c
  where c.token_hash = extensions.digest(v_token, 'sha256')
    and c.usado_em is null and c.revogado_em is null and c.expira_em > now()
  for update;

  -- Mesma mensagem para token errado, usado, expirado ou e-mail diferente (sem enumeração).
  if not found or lower(v_convite.email::text) <> lower(btrim(new.email)) then
    raise exception 'convite_invalido' using errcode = 'P0001';
  end if;

  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido' using errcode = 'P0001';
  end if;

  v_motivo := private.usuario_motivo_indisponivel(v_usuario, v_convite.id);
  if v_motivo is not null then
    raise exception 'usuario_%', v_motivo using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.documento_legal d
                 where d.documento = 'termo_uso' and d.versao = v_meta ->> 'termo_uso' and d.vigente)
     or not exists (select 1 from public.documento_legal d
                    where d.documento = 'aviso_privacidade' and d.versao = v_meta ->> 'aviso_privacidade' and d.vigente)
  then
    raise exception 'consentimento_obrigatorio' using errcode = 'P0001';
  end if;

  -- O token nunca fica gravado em auth.users; convite_id vem do banco, não do cliente.
  new.raw_user_meta_data := (v_meta - 'convite')
    || jsonb_build_object('convite_id', v_convite.id, 'usuario', v_usuario, 'nome', v_nome);
  return new;
end;
$$;

create index if not exists convite_usado_por_idx on public.convite (usado_por);
create index if not exists consentimento_documento_versao_idx on public.consentimento (documento, versao);
