# 53: Boletim de novidades pós-deploy (23/12/2026)

Pedido do dono: aviso personalizado em popup, uma vez por pessoa depois de cada deploy, com o que foi implementado, como um boletim informativo.

## Desenho
- `boletim_novidade` (id, `versao` única ≤ 40, `titulo` ≤ 80, `resumo` ≤ 200, `itens` jsonb 1 a 20 `{titulo ≤ 60, texto ≤ 240, publico: 'todos' | 'admin'}`, sem `<`, `>` nem controle, `publicado_em`, `criado_por`) e `boletim_lido` (perfil, boletim, `lido_em`; cascata ao excluir a pessoa). Ambas com RLS ligada, sem política e sem privilégio: tudo passa por funções.
- `public.boletim_pendente()` (membro ativo): devolve o boletim mais novo ainda não lido, publicado depois da entrada da pessoa, com os itens do papel dela (`admin` só para admin) e o nome para a saudação; nulo se não há. `public.boletim_marcar_lido(uuid)` (membro ativo, limite de 30/min): marca esse e os mais antigos, para não formar fila de popups. Ambas `security definer set search_path = ''`, `execute` só para `authenticated`.
- **Cadastro**: a equipe técnica insere o boletim no próprio deploy, como dono do banco, com `private.registrar_auditoria(..., 'boletim_publicado', ...)`. Não há tela de edição (decisão: texto controlado, sem superfície de ataque). **Regra de entrega: todo deploy registra um boletim** (itens `todos` para o que a pessoa vê; `admin` para o que só a administração usa).
- Web: `features/boletim/` (RPC via server action, validação estrita do formato, `Dialog` real, "Entendi", X e Esc contam como lido). Android: `PopupBoletim` (mesmas regras de validação em `LogicaBoletim`). Texto sempre puro (React e Compose não interpretam HTML).

## Testes
`supabase/tests/boletim_novidades.test.sql` (transação revertida): tabelas fechadas para anônimo e membro, validação dos itens, filtro por papel sem vazar item de admin, marcar lido marca os mais antigos, isolamento entre pessoas, suspenso negado, membro novo não vê boletim antigo, cascata. Web `boletim.test.ts`; Android `BoletimTest`.
