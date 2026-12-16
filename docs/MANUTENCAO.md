# Modo manutenção (atualização em produção)

Tela animada "Estamos atualizando o e-Stagram. Voltamos em breve." no web e no app Android.

## Antes de uma migration ou deploy em produção
1. Vercel → Settings → Environment Variables → criar `MANUTENCAO=1` (Production) e fazer **Redeploy**.
2. Todo o site passa a responder **503** com a tela animada; `GET /api/status` responde `503 {"manutencao":true}`.
3. O app Android consulta `/api/status` ao abrir, ao cair em "sem conexão" e, durante a manutenção, a cada 30 s; mostra a tela animada e volta sozinho.
4. Aplicar a migration/deploy.
5. Remover `MANUTENCAO` (ou colocar `0`) e fazer **Redeploy**. O site e o app voltam sozinhos.

## Notas
- Sem dado de conta em nenhum dos dois endereços; a tela é só HTML/CSS (sem script) e respeita `prefers-reduced-motion`.
- O app só entra em manutenção com 503 + `{"manutencao":true}` do endereço do próprio projeto; falha de rede continua sendo "sem conexão".
- O processo é manual de propósito: o cliente nunca decide isso sozinho.
