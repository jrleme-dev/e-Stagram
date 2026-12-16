# 35 — Interruptor de manutenção no menu Administração

**Pedido do dono (16/12):** "Implemente no menu administração a opção para ativar manutenção e desativar manutenção."

**Decisão de desenho:** o estado vai para uma flag no banco, lida pelo proxy com cache curto e falha aberta. Alternativa descartada: o app chamar a API da Vercel (exigiria um token de projeto dentro do app: segredo de alto poder num servidor exposto). A variável `MANUTENCAO=1` continua como chave de emergência.

**Entrega:** migration `20261216240000_manutencao_painel.sql` (tabela fechada, `status_manutencao()` pública, `admin_estado_manutencao()`, `admin_definir_manutencao()` com auditoria); `lib/manutencao.ts` (+ testes), `proxy.ts`, `app/admin/manutencao/page.tsx`, `features/governanca/{FormManutencao.tsx, acoes.ts, NavAdmin.tsx}`, rótulos da auditoria; teste SQL `supabase/tests/manutencao.test.sql`.

**Verificado:** lint, typecheck, 80 testes, build; proxy contra um Supabase falso local (ligada: 503 em tudo menos `/entrar`, `/2fa`, `/admin/manutencao`; desligada: normal; banco fora do ar: site segue no ar).

**Para o dono testar:** Administração > Manutenção > escrever o motivo, marcar a confirmação, "Ativar manutenção"; em ~10 s o site mostra a tela com o jogo e o app Android entra em manutenção; a página do painel continua abrindo; "Desativar manutenção" volta tudo. Conferir as duas linhas na Auditoria. Requer o 2FA do administrador (como as demais telas de admin).
