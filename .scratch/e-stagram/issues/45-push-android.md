# 45 — Push no Android (Firebase Cloud Messaging)

Projeto Firebase `e-stagram-ca168`. Só o FCM (sem Analytics, por LGPD).

## Entregue
- Migration `20261218100000_push_android.sql` (**não aplicada em produção**; só quando o dono pedir): tabela `push_aparelho` (RLS, sem política, sem grant), `push_android_registrar/remover` (membro ativo, limite 20/h, máx. 5 aparelhos, token validado), `push_preparar` com lista `android`, `push_resultado_android` (service_role; apaga no 5º erro ou se o aparelho foi desinstalado), gatilho dispara para web ou Android.
- Edge Function `enviar-push` com FCM HTTP v1 (**não publicada**). Segredo `FCM_SERVICE_ACCOUNT` só nos segredos da função.
- App: `push/` (validação, controlador, serviço FCM, notificação), chave em Configurações > "Avisos no aparelho", token removido ao sair da conta, auto-init do FCM desligado até a pessoa ligar.
- Testes: `PushTest` (Android, 197 no total, 0 falhas) e `supabase/tests/push_android.test.sql` (passou em produção em transação revertida, nada sobrou).

## Para ativar (pedido expresso do dono)
1. Aplicar a migration e rodar `get_advisors`.
2. Criar o segredo `FCM_SERVICE_ACCOUNT` (chave de conta de serviço do Firebase) no painel do Supabase; nunca no chat.
3. Publicar a Edge Function `enviar-push`.

## Limites conhecidos
Toque na notificação só abre o app (sem deep link); tipo `resposta` sem push; preferências por tipo só na web; atualizar termos/privacidade citando Google/Firebase.
