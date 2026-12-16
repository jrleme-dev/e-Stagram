# Ticket 27: reações em posts e comentários (web + Android)

Pedido do dono (16/12/2026): trocar o "curtir" por reações, em posts e comentários. Escolha: 6 reações fixas, uma por pessoa por alvo.

## Desenho
- Códigos (os mesmos dos Instants): `coracao` ❤️, `riso` 😂, `surpresa` 😮, `triste` 😢, `joia` 👍, `fogo` 🔥.
- `curtida.reacao` (default `coracao`): as curtidas existentes viram corações. `curtir` continua igual (nunca sobrescreve outra reação); `reagir_post` troca; `descurtir` tira.
- `comentario_reacao` (RLS ligada, sem política: só as funções security definer acessam).
- Leitura em lote, sem mexer em `feed_posts`: `reacoes_de_posts(uuid[])` e `reacoes_de_comentarios(uuid[])` (até 50 ids, só alvos visíveis).
- Sem notificação para reação em comentário. Post: a notificação de curtida existente continua só na primeira reação (troca não renotifica).
- Web: botão principal (❤️ liga/desliga), seta ao lado abre o seletor, resumo das mais usadas. Android: toque curte, toque longo abre o seletor.

## Migration
`20261216170000_reacoes.sql` + `supabase/tests/reacoes.test.sql`. **Não aplicada em lugar nenhum**: o projeto dev não está acessível e produção só com ordem expressa do dono.
