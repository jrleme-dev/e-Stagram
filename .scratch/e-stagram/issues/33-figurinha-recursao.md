# 33 — Criar figurinha na web (recursão na policy de INSERT do Storage)

**Relato do dono (16/12):** "Ainda não consigo na web criar uma figurinha para usar num comentário."

**Diagnóstico:** logs de produção mostravam `POST /storage/v1/object/figurinhas/<hash>.webp → 400` a cada tentativa, `figurinha_por_hash` 200, 0 objetos no bucket. Bucket, mimes e `private.membro_ativo` estavam corretos. INSERT simulado como membro (bloco revertido) devolveu `42P17 infinite recursion detected in policy for relation "objects"`.

**Correção:** `supabase/migrations/20261216230000_figurinha_cota_recursao.sql` (cota em função definer, como os outros buckets).

**Pronto quando:** upload de figurinha na web funciona; teste de regressão no SQL; nota em `seguranca.md`.
