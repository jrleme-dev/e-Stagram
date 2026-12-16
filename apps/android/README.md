# e-Stagram Android

Kotlin + Jetpack Compose. Fase 2 do projeto (spec em `docs/ESPECIFICACAO.md`; tickets 10 em diante em `.scratch/e-stagram/issues/`).

## Compilar

Pré-requisitos: JDK 17+, Android SDK (plataforma 37.2) e Node (para gerar os tokens).

1. `npm ci && npm run build -w packages/design-tokens` na raiz (gera `packages/design-tokens/dist/Tokens.kt`, que o Gradle lê direto; o arquivo gerado não é versionado).
2. `echo "sdk.dir=/caminho/do/android-sdk" > apps/android/local.properties` (arquivo ignorado pelo git).
3. `cd apps/android && ./gradlew :app:assembleDebug`.

Não edite cor literal nos componentes: só os tokens (`EstagramLightColors` / `EstagramDarkColors`).
O projeto Supabase usado é o **dev**. Segredos nunca ficam no repositório; `google-services.json` e chaves de assinatura estão no `.gitignore`.
