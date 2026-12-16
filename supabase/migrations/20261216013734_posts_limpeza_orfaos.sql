-- Limpeza de arquivos órfãos do balde "posts" (só service_role, chamada pela Edge Function limpar-instants):
-- arquivo enviado há mais de 1 h que nenhuma imagem de post usa (envio abandonado, erro entre o upload e a publicação,
-- ou post apagado de verdade). Posts removidos de forma lógica continuam com a linha em post_imagem e não entram.
create function public.posts_arquivos_para_limpar(p_limite integer default 200)
returns table (caminho text)
language sql stable security definer set search_path = '' as $$
  select o.name::text from storage.objects o
   where o.bucket_id = 'posts' and o.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.post_imagem pi where pi.arquivo_path = o.name)
   limit greatest(1, least(coalesce(p_limite, 200), 500));
$$;
revoke all on function public.posts_arquivos_para_limpar(integer) from public, anon, authenticated;
grant execute on function public.posts_arquivos_para_limpar(integer) to service_role;
