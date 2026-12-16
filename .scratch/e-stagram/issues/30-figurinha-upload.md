# Ticket 30 — Corrige o envio de figurinha (RLS do Storage)

Sintoma (teste do dono): "não está deixando enviar figurinha". Log de produção: POST /storage/v1/object/figurinhas/<hash>.webp → 400 (violação de RLS).
Causa: upload = INSERT ... RETURNING; exige que a policy de SELECT aceite a linha nova, mas `figurinhas_storage_select` só liberava arquivo já registrado em `figurinha`, e o registro vem depois do upload.
Correção: migration `20261216210000_figurinha_upload_policy.sql` — o dono lê o próprio upload (exceto se removido pelo admin). Teste de regressão em `supabase/tests/figurinhas.test.sql` (não executado: dev inacessível).
