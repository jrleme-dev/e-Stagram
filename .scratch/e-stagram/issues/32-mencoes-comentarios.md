# Ticket 32 — Menções (@) em comentários e respostas

Pedido do dono: "não está dando para mencionar alguém nos comentários".
- Banco (`20261216220000_mencoes_comentarios.sql`, NÃO aplicada em produção): `comentario_mencao` (RLS, sem política, sem privilégio), `private.registrar_mencoes_comentario`, `comentar` registra as menções, `mencoes_de_comentarios(uuid[])`, avisos `mencao` com `comentario_id` (índice único por comentário; o de post passa a valer só sem comentário), limite de 30 marcações/24 h somando posts e comentários, máximo 5 por comentário.
- Web: autocomplete de @ no campo de comentário (`features/mencoes/useMencoes.ts`), @ vira link no texto do comentário, avisos "marcou você em um comentário".
- Android: sugestões de @ no campo de comentário (`PostViewModel.sugerirMencao`), aviso com frase própria. O @ aparece como texto simples, igual ao dos posts.
- Testes: `supabase/tests/mencoes_comentarios.test.sql` (não executado: dev inacessível), `MencoesComentarioTest`.
