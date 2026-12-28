# Ticket 67 — Eventos: busca, calendário por dia e lista compacta (28/12/2026)

Origem: protótipo `e-Stagram_Eventos_50-54-55.html` e proposta `e-Stagram_Eventos_UI-UX.md`. Web (commit `50c500b`, no ar em 28/12/2026) e Android (mesmo dia, ainda sem APK instalado). Sem migration, sem RPC nova.

## O que mudou
- **Busca** por título ou local (ignora acento e maiúscula, até 60 caracteres), filtro no cliente sobre os dados que o banco já autorizou.
- **Calendário** no rail (acima de "Meus lembretes"): destaca os dias com evento da aba atual; toque filtra a lista pelo dia de início (evento de vários dias só casa no dia de início). Chip "dd/mm · Limpar filtro". Até 860 px o painel some e vira o botão "Filtrar por dia", que abre o calendário em Dialog `sheet`.
- **Destaque** ("Próximo evento"/"Em andamento") calculado sobre a lista filtrada, só na aba Próximos; selo sobre a capa com fundo opaco (token).
- **Cartão compacto**: tile, título, selo, data/local e "Lembrar-me" à direita (abaixo do texto em telas estreitas); sem o trecho da descrição (fica só no detalhe e no cartão do feed).
- **Estados**: vazio, sem resultado (com "Limpar busca e filtro"), carregando (`EsqueletoLista` via Suspense, só na lista) e erro com "Tentar de novo" (`router.refresh()`); contagem em `role="status"`.
- Preservado: aba na URL, contratos das RPCs, `.ics`, total e endereço só no detalhe, cartão do feed.
- Prévia com dados fictícios: `/eventos-previa` (só `next dev` ou `PREVIEW_UI=1`).

## Android
- `eventos/FiltroEventos.kt` (lógica pura, espelha `filtro.ts`: busca, dia em Brasília, dias com evento, mês inicial, grade, destaque) e testes em `EventosTest.kt`.
- `ui/TelaEventos.kt`: campo de busca com limpar, botão do calendário que abre `ModalBottomSheet` "Filtrar por dia" (dias com evento tocáveis, hoje contornado, `selected` e descrição "Eventos de <dia>, dd/mm"), chip "dd/mm · Limpar filtro", cartão de destaque (aba Próximos, capa com selo opaco), estados (vazio, sem resultado com "Limpar busca e filtro", carregando com descrição, erro com "Tentar de novo"), anúncio de contagem (`liveRegion`) e sino de lembrete direto na linha (reusa `DialogoLembrete`; atualiza a linha localmente).
- A linha da lista já não mostrava o trecho da descrição; o cartão do feed (`CorpoEventoFeed`) e `destaqueEvento` ficaram intactos.
- Verificação manual em aparelho: `docs/ANDROID-TESTES-PENDENTES.md`.

## Fora deste ticket
- Busca e dia escolhido não persistem ao navegar (de propósito: nada em URL nem em storage).

## Testes
`filtro.ts` (busca, dia em Brasília, dias com evento, grade do mês) em `eventos.test.ts`; `FiltroEventos` no Android em `EventosTest.kt` (`testDebugUnitTest` e `lintDebug` passam).
