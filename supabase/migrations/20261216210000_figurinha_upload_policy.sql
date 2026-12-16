-- Corrige: "não está deixando enviar figurinha" (upload no bucket figurinhas devolvia 400).
-- Causa: o Storage insere o objeto com INSERT ... RETURNING, o que exige que a policy de SELECT também aceite a linha
-- recém-criada. figurinhas_storage_select só liberava arquivos já registrados em public.figurinha, mas o registro vem
-- DEPOIS do upload (registrar_figurinha confere o tamanho do objeto). Resultado: violação de RLS em todo upload.
-- Correção: quem enviou o arquivo pode lê-lo (owner_id), exceto se a figurinha foi removida pelo admin.
-- Os demais membros continuam lendo só o que está registrado e não removido.
drop policy figurinhas_storage_select on storage.objects;
create policy figurinhas_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'figurinhas'
    and (select private.membro_ativo())
    and (
      exists (select 1 from public.figurinha f where (f.path = name or f.som_path = name) and f.removido_em is null)
      or (
        owner_id = (select auth.uid())::text
        and not exists (select 1 from public.figurinha f where (f.path = name or f.som_path = name) and f.removido_em is not null)
      )
    )
  );
