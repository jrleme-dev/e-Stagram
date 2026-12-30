# e-Stagram Android

Kotlin + Jetpack Compose. Fase 2 do projeto (spec em `docs/ESPECIFICACAO.md`; tickets 10 em diante em `.scratch/e-stagram/issues/`).

## Compilar

Pré-requisitos: JDK 17+, Android SDK (plataforma 37.2) e Node (para gerar os tokens).

0. (Automático desde 23/12/2026) o Gradle roda `node scripts/build.mjs` em `packages/design-tokens` antes de compilar; se o Node não estiver no PATH, ele segue com o `dist` que existir (aí rode o passo 1 à mão depois de cada `git pull`).
1. `npm ci && npm run build -w packages/design-tokens` na raiz (gera `packages/design-tokens/dist/Tokens.kt`, que o Gradle lê direto; o arquivo gerado não é versionado).
2. `echo "sdk.dir=/caminho/do/android-sdk" > apps/android/local.properties` (arquivo ignorado pelo git).
3. `cd apps/android && ./gradlew :app:assembleDebug`.

Não edite cor literal nos componentes: só os tokens (`EstagramLightColors` / `EstagramDarkColors`).
O projeto Supabase usado é o **dev**. Segredos nunca ficam no repositório; `google-services.json` e chaves de assinatura estão no `.gitignore`.

## Recursos do app

- **Ícone**: adaptativo + monocromático em `app/src/main/res/mipmap-*`; arte da Play Store em `play/icone-512.png`.
- **Modo offline**: cópia local cifrada em SQLite (`cache/`); detalhes e limites em `.scratch/e-stagram/issues/14-android-icone-offline-acesso.md`.
- **Widget do feed**: posts recentes na tela inicial (`widget/`, Glance e WorkManager); decisões e limites em `.scratch/e-stagram/issues/71-widget-feed-android.md`.
- **Entrar**: "Lembrar e-mail e senha" (só o e-mail fica no app; a senha vai ao gerenciador de senhas do Android) e "Esqueceu a senha?" (o link do e-mail abre a página web de redefinição).

## Release (Google Play)

Veja `docs/ANDROID-PLAY.md` (produção, chave de assinatura, AAB e teste interno). O Gradle recusa gerar release apontando para o DEV ou sem chave de assinatura.

## Testes

- `./gradlew :app:testDebugUnitTest`: testes de unidade com servidor falso (rodam no CI).
- `AoVivoDevTest` roda contra o projeto **DEV** só com `ESTAGRAM_E2E_EMAIL` e `ESTAGRAM_E2E_SENHA` no ambiente (conta de teste criada por convite; nunca use conta real). Liga e remove um 2FA de verdade. Sem as variáveis, é ignorado.
- Dependências: `gradle/verification-metadata.xml` guarda o hash de cada artefato. Ao mudar uma versão: `./gradlew --refresh-dependencies --write-verification-metadata sha256 :app:assembleDebug :app:assembleRelease :app:testDebugUnitTest :app:lintDebug` e revise o diff. Atenção: confira que o bloco `<trusted-artifacts>` (fontes e javadoc, que o Android Studio baixa só para exibir) continua no arquivo depois de regenerar. O `aapt2` é um jar por sistema operacional: os hashes de `windows` e `osx` ficam escritos à mão (conferidos com o `.sha256` do Google Maven) porque o Gradle só registra o do sistema onde roda; ao subir a versão do AGP, adicione os três de novo.
