# 36 — Sala multiplayer (versus) na tela de manutenção

Pedido do dono: um único cenário virtual onde quem espera na manutenção entra e joga com os outros. Decisões: modo **versus** (a bomba machuca os outros), **apelido livre sem ícone**, **plano gratuito** (sala de até 4).

## Entregue
- `features/jogo/versus.ts`: motor da sala (4 cantos seguros, rodadas, contagem, vitória, espectador, treino sozinho) + `versus.test.ts` (14 testes).
- `features/jogo/protocolo.ts`: apelido, ids, presença, comando e snapshot validados; limitador de comandos.
- `features/jogo/sala.ts`: controlador (host = presença mais antiga, passagem de host sem reiniciar, ignora comando/estado forjado) + `sala.test.ts` com relé em memória.
- `features/jogo/transporteRealtime.ts`: Supabase Realtime (Broadcast + Presence, canal público, chave publicável), carga sob demanda.
- `features/jogo/JogoSala.tsx` + botões "Jogar sozinho / Jogar com quem espera" em `JogoEspera.tsx`; `cores.ts` e `Tecla.tsx` extraídos para compartilhar.
- `lib/csp.ts`: `wss://` do Supabase em `connect-src`.
- Correção no motor solo e no versus: chamas antigas envelhecem antes das novas (uma chama nascida num passo grande não some no mesmo passo).

## Verificação
- lint, typecheck, 106 testes, build.
- E2E local (dois Chrome headless + Realtime falso em protocolo Phoenix v2): entrada, lista de jogadores nos dois lados, contagem, "Valendo!", comando do convidado, bomba machucando, host saindo e o outro assumindo, sem violação de CSP.
- Probe cru no Realtime real (navegador do dono): join, presença e broadcast OK.

## Produção
- Deploy `dpl_8XQQCAM2wHFnZn6u1t3wm6p1ueJH` (commit `f90a3f2`) em 16/12/2026, a pedido do dono; CSP em produção já com `wss://`.
- Teste real pelo dono em produção (manutenção ligada, sala com várias pessoas): funcionou.
