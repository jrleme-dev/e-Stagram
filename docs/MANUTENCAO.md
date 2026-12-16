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

## Interruptor no painel (ticket 35)
Além da variável de ambiente, o administrador liga e desliga pelo menu **Administração > Manutenção** (`/admin/manutencao`), **sem redeploy**.
- **Como funciona:** o estado fica no banco (`public.manutencao_estado`, fechada para o cliente). O proxy lê `public.status_manutencao()` com a chave publicável, com cache de 5 s por instância (a mudança leva até ~10 s para valer em todo lugar). Se a leitura falhar, o site segue como estava (falha aberta). O app Android passa a entrar em manutenção sozinho, pois consulta `/api/status`.
- **Quem pode:** só administrador com 2FA (o banco confere), motivo obrigatório (3 a 300 caracteres) e confirmação marcada ao ativar. As duas ações entram na Auditoria ("Manutenção ativada/desativada").
- **Páginas que ficam abertas** com a manutenção ligada pelo painel: `/admin/manutencao`, `/entrar`, `/2fa` e `/2fa/configurar`, para o administrador conseguir entrar e desligar. Todo o resto responde 503.
- **Chave de emergência:** `MANUTENCAO=1` na Vercel (com redeploy) continua ligando tudo, inclusive essas páginas, e vale mesmo com o banco fora do ar. Ela **não** é desligada pelo painel: depois de usar, volte para `0`.
- **Quando usar cada uma:** painel para janelas planejadas (rápido, auditado); variável de ambiente quando o banco ou o login estiverem indisponíveis, ou para o fluxo de migration deste documento.

## Jogo "Festa do Confete" (ticket 34)
A tela de manutenção tem o botão **Jogar enquanto espera**: um jogo original de grade (caixas de papel, bombas de confete e balões), sem relação com marca ou personagem de terceiros. O jogo só começa quando a pessoa clica.
- **Identificação:** cada pessoa joga com o próprio ícone de perfil (e o @usuário no placar). Como a tela de manutenção não tem sessão nem chama o banco, o app guarda **neste aparelho** uma cópia reduzida da foto (64 px) enquanto a pessoa está logada (`features/jogo/SalvarIdentidade.tsx`, montado no `AppShell`). Quem não tem cópia (ou não tem foto) joga com as iniciais ou como "Convidado".
- **Privacidade:** nada vai a servidor. Mesma política do feed offline: uma conta por aparelho, validade de 24 h (renovada a cada 6 h de uso), apagada ao abrir `/entrar` (`LimparOffline`). Recorde e foto ficam só no aparelho.
- **Segurança:** a leitura da cópia é validada (só `data:image/webp|png|jpeg;base64`, nunca SVG nem URL); a resposta de manutenção agora sai com a mesma CSP com nonce do resto do site.
- **Acessibilidade:** teclado (setas/WASD, espaço, P), botões na tela para toque, pausa automática com a aba escondida, anéis e animações calmos com "reduzir movimento".
- **Fora do escopo:** sem ranking nem multijogador (exigiriam banco, que pode estar em migração). O app Android não tem o jogo.

## Sala multiplayer "Festa do Confete versus" (ticket 36)
Na tela de manutenção há dois botões: **Jogar sozinho** (o jogo do ticket 34, com o ícone de perfil) e **Jogar com quem espera**.

- **Sala única e pública**: todo mundo que escolhe "com quem espera" entra no mesmo canal Realtime (`estagram-jogo-manutencao-v1`). Até 4 pessoas jogam; as demais assistem. Entrada por apelido livre (2 a 12 caracteres); nome de usuário e foto não aparecem.
- **Regras**: arena com caixas, cada pessoa num canto, 3 vidas por rodada, a bomba de uma pessoa machuca as outras (e a própria). Caixa vale 10, acertar alguém 100, vencer a rodada 300. Contagem de 4 s, rodadas em sequência enquanto houver 2 ou mais. Sozinho na sala é treino livre (a chama não machuca).
- **Como funciona**: a pessoa que chegou primeiro (presença mais antiga) é o "host": roda a simulação e publica o estado 8 vezes por segundo; as outras só enviam comandos (direção e bomba) quando mudam. Se o host sair, o próximo assume do último estado recebido, sem reiniciar a rodada.
- **Código**: `versus.ts` (motor), `protocolo.ts` (validação de tudo que chega), `sala.ts` (controlador e eleição do host, com um relé em memória para teste), `transporteRealtime.ts` (Supabase Realtime, carregado sob demanda), `JogoSala.tsx` (tela). Testes em `versus.test.ts` e `sala.test.ts`.
- **Limites do plano gratuito**: 200 conexões, 100 mensagens/s e 20 eventos de presença/s em todo o projeto. Uma sala de 4 usa ~35 msg/s. Se muita gente ficar na manutenção, o plano Pro resolve.
- **CSP**: `connect-src` inclui `wss://` do host do Supabase (sem isso o navegador bloqueia o WebSocket).
- Não depende de banco: nenhuma migration, nada a aplicar em produção além do deploy do site.

