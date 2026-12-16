-- Corrige: imagens de posts e avatares não carregavam (assinatura de URL no Storage devolvia 400).
-- Causa: a policy figurinhas_storage_select (storage.objects) consulta public.figurinha, mas o papel authenticated
-- não tinha SELECT na tabela ("permission denied for table figurinha"). O Postgres avalia todas as policies de SELECT
-- permissivas de storage.objects, então o erro derrubou a leitura de TODOS os buckets (posts, avatares, instants).
-- Também quebrava listar_figurinhas (security invoker).
-- Concessão mínima por coluna: hash, imagem_hash, som_hash, som_ext, bytes e removido_por continuam fechados.
-- A RLS (figurinha_select: membro ativo e não removida) segue valendo.
grant select (id, path, som_path, animada, criador_id, criado_em, removido_em) on public.figurinha to authenticated;
