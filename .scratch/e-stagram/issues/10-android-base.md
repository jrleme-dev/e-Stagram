# 10 — Android: base do projeto

Fase 2, parte 2.

## Decisões
- Kotlin + Compose, `minSdk` 26, `compileSdk` 37.2, `targetSdk` 36, AGP 9.2.1 (rebaixado em 16/12: o Android Studio do dono só suporta até 9.2.1) (Kotlin embutido) e Gradle 9.9.4 (wrapper com SHA-256 da distribuição e do jar conferidos).
- Tokens de design: `packages/design-tokens/dist/Tokens.kt` entra como `srcDir`; nunca copiado nem editado.
- Manifest: `allowBackup=false`, regras de extração que excluem tudo (a conta não vai para backup na nuvem nem transferência), `usesCleartextTraffic=false`.
- Build liberado no ambiente depois que o dono liberou os hosts dl.google.com, maven.google.com, services.gradle.org, repo.maven.apache.org e plugins.gradle.org.

## Pronto quando
- [x] `./gradlew :app:assembleDebug` verde
