# 46 — "Esqueceu sua senha?" sem e-mail: o admin libera um código

Pedido do dono (18/12). Histórico das decisões:
1. Trocar a senha só com captcha foi recusado (sem prova de identidade qualquer um tomaria qualquer conta).
2. Código de 6 dígitos por e-mail foi feito, mas o Supabase só edita o modelo do e-mail com SMTP próprio, que o dono não tem. Essa versão foi substituída (continua no histórico do git, commits `bd5eea0` e `030d331`).
3. **Versão final:** o admin libera a troca e passa o código ao membro.

## Fluxo
- Membro esqueceu a senha → pede ajuda ao admin por um canal de confiança (WhatsApp, pessoalmente).
- Admin: `/admin/membros` → "Liberar troca de senha" (motivo obrigatório, exige 2FA) → o painel mostra **uma vez** um código de 6 dígitos (uso único, vale 30 minutos). Não vale para admin, para si mesmo nem para conta suspensa/desativada. Um código novo invalida o anterior.
- Membro: tela de entrada → "Esqueceu sua senha?" (web `/esqueci-senha` e app) → @usuário, código de 6 dígitos (seis caixas), Nova senha, Repita a nova senha, "Mostrar senha" → "Alterar senha". Todas as sessões são encerradas e ele volta para entrar com a senha nova (aviso "Senha alterada").

## Desenho
- Banco (`20261218110000_troca_senha_admin.sql`, **não aplicada em produção**): tabela `senha_codigo` (RLS sem política, sem grants; só o hash do código, preso à pessoa), `admin_liberar_troca_senha` (admin aal2, motivo, 20/hora, auditoria `troca_senha_liberada` sem o código), `verificar_codigo_troca_senha` e `concluir_troca_senha` (só `service_role`; resposta única para tudo que não bate; **5 erros bloqueiam o código**; auditoria `senha_redefinida_por_codigo`; encerra sessões).
- Edge Function `redefinir-senha` (**não publicada**, `verify_jwt=false`): valida formatos, confere o código no banco, grava a senha pelo Auth (política de senha do Auth vale; senha fraca não gasta o código) e conclui.
- Web: ação `redefinirComCodigo` (chama a função), `liberarTrocaSenha` e botão no painel; rótulos na auditoria. Android: tela única no mesmo desenho, sem salvar nada no aparelho.

## Para ativar (só quando o dono pedir)
1. Aplicar a migration e rodar `get_advisors` (segurança e performance).
2. Publicar a Edge Function `redefinir-senha` (sem segredo novo: usa o `SUPABASE_SERVICE_ROLE_KEY` próprio da função).
3. Deploy da web.

## Limites
Conta com 2FA continua exigindo o app autenticador para entrar (a troca de senha não remove o 2FA). A senha do admin não se recupera por aqui (só pelo SQL Editor). O admin precisa confirmar por outro meio que é mesmo a pessoa. O link antigo de e-mail (`/redefinir-senha?token_hash=`) continua existindo, mas hoje não há e-mail.
