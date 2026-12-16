# 09 — Push na web (PWA)

Fase 2, parte 1. Notificações do sistema para a PWA instalada ou aberta no navegador.

## Escopo
- Eventos: novo seguidor, curtida, comentário, Instant recebido e reação a Instant. **Não** envia avisos de moderação.
- Preferências por tipo (seguidor, curtida, comentário, instant), por pessoa; até 5 aparelhos.
- Texto só com quem fez o quê; nunca conteúdo de post, comentário ou Instant.

## Desenho
- Banco: `push_assinatura`, `push_preferencia` (RLS sem política; acesso só por RPC `security definer`). Gatilho `notificacao_push` em `public.notificacao` chama a Edge Function `enviar-push` via `pg_net` com token do Vault.
- Edge Function `enviar-push`: confere o token, pede `push_preparar` (decide e monta o texto), envia com `web-push` (VAPID), devolve o resultado por `push_resultado` (apaga 404/410 e 5 falhas).
- VAPID gerado no primeiro uso; privada só no Vault.
- Cliente: `src/features/push/*`, seção em `/configuracoes`, `sw.js` com `push` e `notificationclick` (só caminhos internos), `BotaoSair` remove o aparelho ao sair.

## Pronto quando
- [x] Migration `push_web` + `supabase/tests/push_web.test.sql` (TESTES_OK)
- [x] Edge Function publicada em DEV, 401/405 sem token
- [x] Testes de unidade (37) e E2E `push.spec.ts`
- [x] Advisors tratados, `npm audit` limpo, lint/typecheck/build
- [x] Entrega real em celular confirmada pelo dono em 16/12 (seguidor e menção)

Segurança: `.scratch/e-stagram/seguranca.md`, seção "Verificado na fatia 9".
