# 34 — Jogo na tela de manutenção, com o ícone de perfil como identificação

**Pedido do dono (16/12):** "Verifique a possibilidade de criar um jogo no estilo bomber-man para os usuários que estejam aguardando na tela de manutenção web" e "Construa e utilize o ícone do perfil do usuário como identificação de cada um".

**Decisões:** jogo original (nome, arte e personagens próprios: "Festa do Confete"); individual, sem ranking (o banco pode estar em migração); identificação = ícone + @usuário do próprio jogador, guardados no aparelho enquanto logado.

**Entrega:** `features/jogo/{motor.ts, identidade.ts, SalvarIdentidade.tsx, JogoEspera.tsx, jogo.module.css}`, botão em `app/manutencao/page.tsx`, CSP com nonce na resposta de manutenção (`proxy.ts`), limpeza em `LimparOffline`. Sem migration.

**Verificado:** 16 testes do motor + 5 da identidade; lint, typecheck, build; partida real em Chrome headless com `MANUTENCAO=1` (placar com @usuário, foto no personagem, bomba, pontos, perda de vida, pausa; zero violações de CSP); Storage devolve `access-control-allow-origin: *` (captura da foto).

**Para o dono testar:** (1) logado, abrir o feed e esperar uns segundos; (2) `MANUTENCAO=1` + redeploy; (3) abrir o site, "Jogar enquanto espera": o seu ícone deve aparecer no personagem e no placar; (4) sair da conta (ou abrir /entrar) e conferir que o ícone some; (5) no celular, jogar pelos botões.
