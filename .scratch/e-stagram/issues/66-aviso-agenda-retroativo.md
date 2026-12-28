# 66. Aviso da Agenda no feed Geral também para data retroativa (28/12/2026)

Pedido do dono: os posts da Agenda Diária, mesmo com data retroativa, não apareciam no feed Geral. Causa: `agenda_criar_aviso` ignorava data passada e `agenda_aviso` só mostrava no Geral com `data >= hoje` (ticket 52).

## Regra nova
- Toda publicação cria o aviso (um por edição, `on conflict do nothing`), inclusive de data passada.
- Geral mostra o aviso enquanto `greatest(data da edição, dia de atualizada_em em America/Sao_Paulo) >= hoje`. `atualizada_em` muda na publicação e em cada troca ("Substituir"), então publicar ou trocar traz o aviso de volta ao Geral naquele dia, sem duplicar o post. O detalhe mostra sempre.
- Mantidos por decisão do dono: diálogo de confirmação ao substituir uma Diária da mesma data.
- Backfill único na migration: edição publicada ou trocada hoje que ficou sem aviso (a de 23/12, trocada hoje) ganha o post.

## Entrega
Migration `20261228130000_agenda_aviso_retroativo.sql` (só corpo de `private.agenda_aviso` e `private.agenda_criar_aviso` + backfill; sem tabela, RLS ou grant novos). `supabase/tests/agenda_aviso_feed.test.sql` atualizado (retroativa gera aviso e aparece no dia; some no dia seguinte; troca traz de volta sem duplicar; data de ontem publicada hoje continua no Geral).
