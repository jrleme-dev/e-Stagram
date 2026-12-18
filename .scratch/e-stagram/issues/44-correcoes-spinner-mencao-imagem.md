# 44 — Correções: spinner (web), menção em gradiente (app), imagem recusada (app)

- **Spinner web:** o anel de borda com um lado aberto parecia um "{" e a regra global de "reduzir movimento" zerava a animação de CSS. Agora o indicador é um SVG com trilho fechado e um arco que gira por SMIL (não depende de CSS).
- **Menção no app:** `ui/Mencoes.kt` (`TrechosMencao`, `TextoComMencoes`); `@usuario` no post e nos comentários usa o gradiente roxo→azul (`bordaDegrade`). Diferença para a web: o app colore todo `@usuario` bem formado; a web só liga quem o banco confirma ser membro ativo.
- **Imagem recusada no app (desde o ticket 18):** `BitmapFactory.decodeStream` com `inJustDecodeBounds` devolve sempre nulo e o código tratava isso como "arquivo inválido", recusando toda imagem. Corrigido; HEIC, HEIF e AVIF passam a ser aceitos na entrada (a saída continua WebP).
- APK de teste 0.4.1 (versionCode 6).
