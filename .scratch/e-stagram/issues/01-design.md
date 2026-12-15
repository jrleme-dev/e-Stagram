# 01 — Design: tokens e componentes
Depende de: 00. Referência: `docs/design/UI-UX-v1.0.md` (spec) e `docs/design/prancha-conceitual.png`.

## Estado (2026-12-15)
Implementado na `main`:
- `packages/design-tokens`: `tokens.json` (cores claro/escuro, tipografia, espaço, raio, alvo, avatar, movimento, elevação) gerando CSS e Kotlin; 56 testes de contraste (WCAG AA) para os pares reais.
- Tema claro, escuro e sistema, sem flash (preferência só no aparelho), movimento reduzido respeitado.
- Primitivos em `apps/web/src/components/ui`: Button (primary, secondary, ghost, danger, carregando sem mudar largura), IconButton, Input, Textarea, Avatar, Badge e CountBadge (99+), Card, Tabs (teclado WAI-ARIA), Dialog e Sheet (`<dialog>` nativo), Toast (aria-live), Skeleton, Spinner, EmptyState, ErrorState, Banner, ícones e Logo provisório em SVG.
- Social: PostCard, MediaGrid (1 a 4), Composer (contador por pontos de código Unicode), LikeButton e FollowButton (locais).
- Shell responsivo: barra inferior (<768), rail de 72 px (768 a 1199), sidebar + feed + painel contextual (>=1200). Rotas de prévia `/feed`, `/catalogo`, `/configuracoes` e placeholders, só em `next dev` ou `PREVIEW_UI=1`.
- Verificado em Chrome em 320, 390, 768, 1024, 1280 e 1440 px, claro e escuro: sem rolagem horizontal, sem erro de console, axe WCAG 2.2 AA sem violações em 390 e 1280.

## Falta para fechar o ticket
- **Menu** (PostMenu/contextual) e Dialog com retorno de foco testado por E2E: ficam para a fatia 3, quando houver uso real.
- Logo: conceito recebido em `docs/design/logo-conceito.png` e redesenhado em SVG (`Logo.tsx`). Faltam o arquivo de marca final e as variantes monocromáticas, após aprovação do dono.
- Capturas versionadas (AC-01) e auditoria manual de teclado e zoom 200%.
- Gerar e consumir `Tokens.kt` só na fase 2 (o gerador já existe).

## Decisões pendentes (spec, seção 14)
Logo definitivo; recuperação de senha e método alternativo de 2FA; categorias e limites de denúncia; limites de nome, cargo, setor e avatar; vínculo convite-e-mail; post só com mídia; incluir o próprio autor em Seguindo; contagem Unicode final; política de cache privado.

## Desvios em relação à spec
- Código em `apps/web/src/` como a spec pede (o scaffold inicial estava sem `src`).
- Contraste de `action.primary` sobre `bg.surface` no escuro é 2,99:1; o botão é identificado pelo rótulo (5,70:1), então não é exigido (WCAG 1.4.11). O Button usa contorno de foco no escuro por segurança.
- Prévia de feed usa blocos de gradiente no lugar de fotos (sem imagens externas).

## Atualização 15/12/2026 (tema escuro)
- Fundo de página no tema escuro segue a imagem de referência do dono (`Logo_e-Stagram_em_Gradiente_Neon`): base `bg.canvas` índigo (#070739) com brilhos violeta (canto superior esquerdo) e azul (inferior direito) via token `--bg-backdrop`. Superfícies e bordas do escuro passaram de cinza-azulado para índigo (#10124A, #1A1D5E, #2F3485). Todos os pares de contraste e o texto sobre os brilhos testados em `contraste.test.mjs` (74 testes).
