-- Um DELETE com RLS também exige enxergar a linha (política de SELECT). Para o autor conseguir limpar um envio
-- que falhou (arquivo ainda sem post), ele precisa enxergar os próprios arquivos na própria pasta.
drop policy posts_storage_select on storage.objects;
create policy posts_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'posts'
    and (select private.membro_ativo())
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.post_imagem pi
        join public.post p on p.id = pi.post_id
        where pi.arquivo_path = name
      )
    )
  );
