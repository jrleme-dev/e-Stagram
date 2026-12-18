# 47 — Aviso ao admin de pedido de troca de senha, Administração no app e imagens inteiras

## Pedido do dono
1. Avisar o admin quando alguém pedir a troca de senha.
2. App Android com a Administração igual à web, quando logado como admin.
3. Imagens do post sem cortar.

## Desenho
- **Pedido**: tela "Esqueci minha senha" (web e app) ganha "Avisar o administrador". RPC `solicitar_troca_senha(p_usuario)` (anon + authenticated): resposta sempre igual (não revela se o @usuário existe), 1 pedido aberto por pessoa, 10/h por origem (`cf-connecting-ip`), 40/h no total. Cria notificação `moderacao` com `ator_id` = quem pediu, para cada admin ativo; push só para admin (corpo "<nome> pediu a liberação da troca de senha", abre `/admin/membros?q=<usuario>`).
- Tabela `senha_pedido` (RLS ligada, sem grants); fila lida só por `admin_pedidos_senha()` (admin + 2FA). Liberar o código (`admin_liberar_troca_senha`) marca o pedido como atendido; atendidos com mais de 7 dias são apagados.
- **Web**: seção "Pedidos de troca de senha" no topo de `/admin/membros`; notificação com link para o membro.
- **App**: tela Administração (menu da conta, só admin) com Membros (pedidos no topo, buscar, liberar senha, suspender, reativar, desativar, anonimizar), Denúncias, Convites (novo, reemitir, revogar, compartilhar link), Tickets, Auditoria e Manutenção. O banco decide tudo (RPC + 2FA); o app só valida formato e mostra mensagens fixas. Código de 6 dígitos mostrado uma vez, nunca copiado. Só na web: "apagar membro por completo" (Storage) e a foto de Instant.
- **Imagens**: post com 1 imagem usa a proporção real (web `aspect-ratio`, app `aspectRatio` 0,5 a 2,4); várias imagens ficam na grade, cada uma inteira (`contain`/`Fit`). Já eram reduzidas a 1600 px no envio.

## Aplicar em produção (somente quando o dono pedir)
1. Migration `20261218140000_pedido_troca_senha.sql`; depois `get_advisors` (segurança e desempenho).
2. Deploy da web (com ou sem manutenção, como o dono pedir). Sem função nova nem segredo novo.
3. Push para admin só chega se o admin tiver aparelho/navegador registrado.

## Testes
- SQL `supabase/tests/pedido_troca_senha.test.sql`: rodou em transação revertida na produção (`TESTES_OK_REVERTIDO`), nada sobrou.
- Android: 210 testes, lint limpo. Web: 117 testes, lint, typecheck e build ok.
