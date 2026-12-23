# 55. Todo membro cria eventos (23/12/2026)

Pedido do dono: "Implementar para os usuários poder criar seus eventos". Decisões aprovadas (perguntas de 23/12):
- **Quem**: todo membro ativo, sem aprovação prévia.
- **Limites do membro comum**: 1 evento por dia (janela de 24 h, contando os cancelados, para impedir cancelar e recriar) e no máximo 2 eventos ativos (não cancelados e ainda não terminados).
- **Organizador (concedido pelo admin) e admin**: mantêm o teto de antes, 10 por dia, sem teto de ativos. Na tela Organizadores a permissão passa a se chamar "Mais eventos".
- Público continua "todos"; o post do evento tem o criador como autor; o admin continua cancelando (com motivo) ou removendo qualquer evento; denúncia do post continua valendo.

## Banco (`20261223160000_evento_todo_membro.sql`)
`private.evento_pode_criar()` passa a ser "membro ativo". `public.evento_criar` (mesma assinatura) aplica os limites dentro da função, sob lock por pessoa (`limite_eventos`, `limite_eventos_ativos`). A auditoria `evento_criado` marca se foi organizador. Quem gere (editar/cancelar) continua sendo o criador ou o admin com 2FA. Sem manutenção obrigatória; sem mudança no cliente além de textos e das duas mensagens de erro.

## Testes
`supabase/tests/evento_todo_membro.test.sql` (novo) e `eventos.test.sql` (duas asserções trocadas e a revogação agora volta ao limite comum). Web e Android: mensagens `limite_eventos`/`limite_eventos_ativos`.

## Pendente
Aplicar a migration quando o dono pedir (junto de um boletim); app Android novo para as mensagens.
