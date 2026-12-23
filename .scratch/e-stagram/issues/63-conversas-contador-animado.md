# 63. Mensagens não lidas só em Conversas, com ícone animado (23/12/2026)

Pedido do dono: separar das notificações as de conversas (mensagens recebidas não lidas), mostrar o número no item Conversas e não em Notificações, e animar Conversas quando houver mensagem não lida.

## O que já era assim (conferido)
Mensagens diretas nunca entram em `notificacao` (têm contador próprio, `public.mensagens_nao_lidas()`, que ignora conversas silenciadas ou que a pessoa deixou). O selo de Notificações usa `notificacoes_nao_lidas()`; o de Conversas, `mensagens_nao_lidas()`. Na web o selo de Conversas está no menu lateral e no ícone do topo (mobile); no Android, no ícone de Conversas do topo. Medido num navegador com 3 mensagens e 2 avisos: Conversas mostra 3 e Notificações 2, em 1400, 900 e 390 px.

## Entrega
- Animação: com mensagem não lida o ícone de Conversas balança por ~0,7 s a cada 5 s (web: CSS `data-nova`; Android: `balancarParaChamar`). Não anima com "Remover animações", com movimento reduzido do sistema ou escala de animações zero. O número continua no selo.
- Teste `features/mensagens/separacao.test.ts` (cada item usa o seu contador, a animação está ligada, `enviar_mensagem` não grava em `notificacao`).
- Sem migration.

## Se o número ainda aparecer em Notificações
Seria um aviso de verdade do sino (curtida, menção, evento...), não mensagem. Anotar o tipo e a tela.

## Fora do escopo
Som, vibração ou título da aba piscando; contador no ícone do app (badge do PWA).
