# 61. Menções só entre quem se segue mutuamente e @todos do admin (23/12/2026)

Pedido do dono: "A menção só pode aparecer pessoas que se seguem mutuamente, só o admin pode mencionar @todos sem precisar seguir".

## Regras
- Membro comum: só pode marcar (e só vê nas sugestões) quem se segue mutuamente com ele (`private.sao_mutuos`: os dois se seguem, ambos ativos, sem bloqueio). Marcar quem não é mútuo é **ignorado em silêncio** (o texto fica, o `@` não vira link nem avisa), para não revelar quem existe nem quem segue quem.
- Admin (ativo e com 2FA, `private.eh_admin()`): marca qualquer membro ativo sem seguir; sem 2FA (aal1) vale a regra comum.
- `@todos` (e `@todas`): só o admin com 2FA. Avisa todos os membros ativos, menos o autor e quem tem bloqueio com ele, uma vez por post/comentário (quem já foi avisado por menção direta não repete). Para os demais, `@todos` é texto comum.
- `todos` e `todas` viraram nomes de usuário reservados (`private.usuario_reservado_sistema`); nenhum membro tinha esses nomes na produção.
- Limites: `@todos` no máximo 3 vezes em 24 h por admin (`limite_todos`; contado em `log_auditoria`, ação `mencao_todos`, porque `consumir_limite` só guarda 1 hora); não entra nos 5 por publicação nem nos 30 por dia; não grava linha por pessoa em `post_mencao`/`comentario_mencao` (o `@todos` fica como texto simples na tela); editar não avisa de novo.
- Sugestões (`sugerir_mencoes`): comum vê só mútuos; admin com 2FA vê todos os ativos não bloqueados e a linha "todos / Todos os membros" primeiro quando o prefixo combina.
- Regressão evitada: a migration do ticket 60 tinha tirado o filtro de bloqueio de `registrar_mencoes_comentario`; voltou (e vale também na 61).

## Entrega
- Banco: `20261223200000_mencoes_mutuos_todos.sql`; testes `mencoes_mutuos_todos.test.sql` (novo) e ajustes em `mencoes`, `mencoes_comentarios` e `comentario_editar` (seguem mutuamente antes de marcar).
- Web e Android: mensagem de `limite_todos` (3 por 24 h) e texto geral de limite de marcações.

## Fora do escopo
Menção a grupos/setores, `@todos` por membro comum, push especial para `@todos` (usa o mesmo aviso de menção e a preferência "Menções").
