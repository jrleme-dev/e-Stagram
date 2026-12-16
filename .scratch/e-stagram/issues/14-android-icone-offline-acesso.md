# 14 — Android: ícone, modo offline (SQLite), "Esqueceu a senha?" e "Lembrar"

Pedido do dono (16/12). Também toca a web: página `/redefinir-senha` (destino do link do e-mail de recuperação).

## Ícone
- Ícone adaptativo (fundo `#070634` + bolha da logo), versão monocromática (ícones temáticos do Android 13) e arte 512 px para a Play Store em `apps/android/play/icone-512.png`. Gerado a partir da logo enviada; a arte da marca não é "cor de componente".

## "Esqueceu a senha?"
- App: tela própria; chama `POST /auth/v1/recover` do Supabase. Resposta **igual** exista a conta ou não (falha do servidor também vira "enviado"; só falta de rede e limite de envio aparecem como erro).
- Web: `/redefinir-senha?token_hash=...&type=recovery` (pública). A página só mostra o formulário; o token é gasto **no envio** (leitores de link de e-mail não o consomem). Senha 8–72; conta com 2FA pede o código (o Supabase exige aal2 para trocar a senha); ao salvar, `signOut` **global** (derruba todas as sessões) e volta ao login.
- Decisão: a senha nova é criada na web (o app não abre link nem guarda token de recuperação). O e-mail precisa do modelo apontando para a web (ver `docs/PRODUCAO.md`, passo manual do dono).
- Spec: ficava "sem recuperação de senha na v1 (a decidir)"; o dono decidiu implementar.

## "Lembrar e-mail e senha"
- O app guarda **só o e-mail** (SharedPreferences privado, fora do backup) e a escolha da caixa. **A senha nunca é gravada pelo app**: o campo declara `ContentType.Password` e, no "Entrar", o app chama `AutofillManager.commit()`; quem guarda a senha é o gerenciador de senhas do Android (Google), cifrado e atrás da tela de bloqueio. Desmarcar apaga o e-mail salvo.
- Alternativa descartada: guardar a senha no Keystore. Um dispositivo com root ou um backup mal feito exporia a senha; o sistema já resolve isso melhor.
- Sair da conta mantém o e-mail lembrado (é o objetivo); "Esqueceu" já vem com o e-mail digitado.

## Modo offline (SQLite)
- `cache/CacheSqlite` (`SQLiteOpenHelper`, sem dependência nova): tabelas `feed_cache` e `perfil_cache`; cada linha é JSON **cifrado** (AES-GCM, chave do Keystore, AAD = conta+aba+posição; linha que não decifra é apagada). Consultas parametrizadas.
- O que fica salvo: só a **primeira página** (20 posts) de cada aba e o perfil da conta. Validade de 14 dias. Tudo é por conta (`usuario_id`).
- Fluxo: o feed mostra a cópia na hora e pede o servidor; resposta nova **substitui** a cópia (post apagado/editado no servidor muda aqui). Sem rede: mantém a cópia, mostra o aviso "Sem conexão. Mostrando posts salvos em dd/MM às HH:mm" e esconde "Ver mais". Quando a internet volta (`ConnectivityManager`), atualiza sozinho.
- Abrir o app sem internet: se o perfil salvo existe, é ativo e (admin) a sessão é aal2, abre direto no feed salvo; senão, "Sem conexão". Ao reconectar o servidor confere de novo; `403`/`401` encerra a sessão.
- **Toda saída da conta apaga a cópia** (Sair, sessão expirada, conta indisponível). 
- **Fora de escopo (e por quê)**: fila de ações offline (curtir, comentar, publicar). O app ainda não tem essas ações; quando entrarem, usar fila de saída (outbox) no mesmo SQLite com idempotência no servidor. Imagens: o feed Android ainda não as mostra.

## Pronto quando
- [x] Compila (debug e release), lint, testes de unidade (48 + 1 ao vivo, ignorado sem conta) e web (lint, tsc, 44 unit, build, E2E `redefinir-senha` 2/2 com axe)
- [ ] Dono: configurar o e-mail de recuperação no Supabase (modelo + SMTP) e testar o link de verdade
- [ ] Dono, no aparelho: ícone na tela inicial e no modo temático; "Lembrar" com o gerenciador de senhas; modo avião com o app aberto e fechado; voltar a rede
