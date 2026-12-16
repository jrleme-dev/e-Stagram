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

## Jogo "Festa do Confete" (ticket 34)
A tela de manutenção tem o botão **Jogar enquanto espera**: um jogo original de grade (caixas de papel, bombas de confete e balões), sem relação com marca ou personagem de terceiros. O jogo só começa quando a pessoa clica.
- **Identificação:** cada pessoa joga com o próprio ícone de perfil (e o @usuário no placar). Como a tela de manutenção não tem sessão nem chama o banco, o app guarda **neste aparelho** uma cópia reduzida da foto (64 px) enquanto a pessoa está logada (`features/jogo/SalvarIdentidade.tsx`, montado no `AppShell`). Quem não tem cópia (ou não tem foto) joga com as iniciais ou como "Convidado".
- **Privacidade:** nada vai a servidor. Mesma política do feed offline: uma conta por aparelho, validade de 24 h (renovada a cada 6 h de uso), apagada ao abrir `/entrar` (`LimparOffline`). Recorde e foto ficam só no aparelho.
- **Segurança:** a leitura da cópia é validada (só `data:image/webp|png|jpeg;base64`, nunca SVG nem URL); a resposta de manutenção agora sai com a mesma CSP com nonce do resto do site.
- **Acessibilidade:** teclado (setas/WASD, espaço, P), botões na tela para toque, pausa automática com a aba escondida, anéis e animações calmos com "reduzir movimento".
- **Fora do escopo:** sem ranking nem multijogador (exigiriam banco, que pode estar em migração). O app Android não tem o jogo.
