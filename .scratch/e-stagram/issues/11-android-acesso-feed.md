# 11 — Android: login, 2FA, sessão e feed (leitura)

Fase 2, parte 2. Primeira funcionalidade do app.

## Decisões
- **Cliente HTTP próprio (OkHttp + kotlinx.serialization) em vez de supabase-kt.** O app só usa 6 chamadas (token, desafio/verificação do 2FA, renovação, logout, `perfil`, `feed_posts`); menos dependências para auditar e nenhum comportamento escondido de sessão. Reavaliar se o app crescer (Storage com upload, Realtime).
- Só a chave **publicável** vai no app (`BuildConfig`); `service_role` nunca. O app aponta para o projeto **DEV**.
- Sessão: tokens cifrados com AES-GCM, chave no Android Keystore, gravação síncrona; qualquer falha ao decifrar descarta a sessão. `allowBackup=false` e extração de dados excluída. A sessão parcial (antes do código do 2FA) fica só na memória.
- Renovação do token com trava (uma por vez; o token de renovação é de uso único), antecipada 60 s antes de expirar e repetida uma vez em caso de 401.
- Administrador só entra com 2FA ativo (aal2); sem 2FA a pessoa é orientada a configurar na web. Perfil não `ativo` é recusado e a sessão é encerrada. O banco continua sendo a barreira real.
- Imagens e Instants **ainda não** (próximos tickets); o feed mostra "N imagens (veja na versão web)".
- Sem push ainda: depende do `google-services.json` do projeto Firebase do dono (ver ticket 12).

## Pronto quando
- [x] 19 testes com servidor falso (login, 2FA, renovação, 401, sem rede, resposta enorme, sem texto do servidor na tela) + 5 de utilitários
- [x] Teste ao vivo contra o DEV (`AoVivoDevTest`, só com `ESTAGRAM_E2E_EMAIL` e `ESTAGRAM_E2E_SENHA`): login, perfil, feed, 2FA real com TOTP calculado, renovação e sair
- [x] Build de release (R8) e `lintDebug` sem erros
- [x] Dependências verificadas por hash (`gradle/verification-metadata.xml`); job `android` no CI
- [ ] **Teste em aparelho ou emulador (dono)**: não há emulador no ambiente de desenvolvimento (sem KVM). Telas, teclado, leitor de tela e o Keystore só foram compilados, não executados.
- [ ] Ícone do app (hoje o padrão do Android) e nome nas lojas
