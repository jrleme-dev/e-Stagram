import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Firebase (só push/FCM, sem Analytics): o google-services.json fica FORA do repositório (ignorado pelo git).
// Sem o arquivo o app compila e roda normalmente, só sem push; com ele, o plugin do Google Services é aplicado.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")

// --- Configuração de release (nada secreto fica no repositório) ---
// Valores vêm de -P na linha de comando, de ~/.gradle/gradle.properties ou de variáveis de ambiente (ESTAGRAM_...).
// A chave de assinatura fica em apps/android/keystore.properties (ignorado pelo git); veja docs/ANDROID-PLAY.md.
fun configuracao(nome: String): String? =
    (project.findProperty(nome) as String?)?.takeIf { it.isNotBlank() }
        ?: System.getenv(nome.replace('.', '_').uppercase())?.takeIf { it.isNotBlank() }

// O projeto dev foi descartado (16/12/2026): o padrão agora é a produção. Um release ainda recusa o endereço antigo.
val urlDev = "https://fcobditnjyivfesshxio.supabase.co"
val urlPadrao = "https://nmgeoffslepvnayrqypt.supabase.co"
val chaveDev = "sb_publishable_Hi3PFRjDHiGWa-tX2scaoQ_iiVsbZ0H"
// Chave publicável da produção (pública por desenho; nunca a service_role).
val chavePadrao = "sb_publishable_MblbjyXF-5Jgu2lqJ4uLVA_qs18tL6G"
val urlRelease = configuracao("estagram.supabaseUrl") ?: urlPadrao
val chaveRelease = configuracao("estagram.supabaseChavePublicavel") ?: chavePadrao
val chavesAssinatura = Properties().apply {
    val arquivo = rootProject.file("keystore.properties")
    if (arquivo.exists()) arquivo.inputStream().use { load(it) }
}

android {
    namespace = "br.com.jrlemedev.estagram"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "br.com.jrlemedev.estagram"
        minSdk = 26
        targetSdk = 36
        // Cada envio ao Google Play precisa de um versionCode maior que o anterior: -Pestagram.versionCode=2
        versionCode = configuracao("estagram.versionCode")?.toIntOrNull() ?: 1
        versionName = configuracao("estagram.versionName") ?: "0.1.0"

        // Valores públicos (URL e chave publicável do projeto DEV). Nunca colocar service_role aqui.
        buildConfigField("String", "SUPABASE_URL", "\"$urlPadrao\"")
        buildConfigField("String", "SUPABASE_CHAVE_PUBLICAVEL", "\"$chavePadrao\"")
        // Endereço público de estado do serviço (sem dado de conta): responde 503 durante a manutenção.
        buildConfigField("String", "STATUS_URL", "\"https://e-stagram.vercel.app/api/status\"")
        // Endereço público do site (o admin monta o link de convite com ele).
        buildConfigField("String", "SITE_URL", "\"https://e-stagram.vercel.app\"")
    }

    signingConfigs {
        if (chavesAssinatura.getProperty("storeFile") != null) {
            create("release") {
                storeFile = rootProject.file(chavesAssinatura.getProperty("storeFile"))
                storePassword = chavesAssinatura.getProperty("storePassword")
                keyAlias = chavesAssinatura.getProperty("keyAlias")
                keyPassword = chavesAssinatura.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // O release aponta para o projeto informado em -Pestagram.supabaseUrl (produção); sem isso a verificação abaixo barra.
            buildConfigField("String", "SUPABASE_URL", "\"$urlRelease\"")
            buildConfigField("String", "SUPABASE_CHAVE_PUBLICAVEL", "\"$chaveRelease\"")
            signingConfigs.findByName("release")?.let { signingConfig = it }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions { unitTests.isReturnDefaultValues = true }

    // Tokens gerados (packages/design-tokens/dist/Tokens.kt): fonte única, nunca copiada nem editada aqui.
    sourceSets["main"].kotlin.srcDir("../../../packages/design-tokens/dist")
}

// Regenera os tokens e as artes festivas (dist/*.kt) antes de compilar: o dist não é versionado e um dist antigo
// (de antes de um `git pull`) quebra a compilação com "Unresolved reference". Se o Node não existir, segue com o dist atual.
val gerarTokens by tasks.registering(Exec::class) {
    workingDir = file("../../../packages/design-tokens")
    commandLine("node", "scripts/build.mjs")
    isIgnoreExitValue = true
}
tasks.named("preBuild") { dependsOn(gerarTokens) }

dependencies {
    val bom = platform("androidx.compose:compose-bom:2026.12.00")
    implementation(bom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    // Push (FCM). BoM mantém as versões compatíveis; só o Messaging, sem Analytics (coleta mínima, LGPD).
    implementation(platform("com.google.firebase:firebase-bom:35.3.0"))
    implementation("com.google.firebase:firebase-messaging")

    // Widget do feed na tela inicial (ticket 71): Glance desenha e o WorkManager agenda (internet, bateria e novas tentativas).
    implementation("androidx.glance:glance-appwidget:1.2.0")
    implementation("androidx.work:work-runtime:2.12.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("com.squareup.okhttp3:mockwebserver:5.5.1")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
}

// Trava de segurança: um release (APK/AAB para o Google Play) nunca sai assinado com chave de teste nem apontando para o DEV.
gradle.taskGraph.whenReady {
    val gerandoRelease = allTasks.any { it.path.startsWith(":app:") && (it.name == "bundleRelease" || it.name == "assembleRelease") }
    if (gerandoRelease) {
        val permitirDev = configuracao("estagram.permitirDevNoRelease") == "true"
        if (urlRelease == urlDev && !permitirDev) {
            throw GradleException("Release apontando para o projeto DEV. Informe -Pestagram.supabaseUrl e -Pestagram.supabaseChavePublicavel do projeto de produção (docs/ANDROID-PLAY.md).")
        }
        if (!urlRelease.startsWith("https://")) throw GradleException("A URL do Supabase precisa ser https.")
        if (chavesAssinatura.getProperty("storeFile") == null && !permitirDev) {
            throw GradleException("Sem chave de assinatura: crie apps/android/keystore.properties (docs/ANDROID-PLAY.md).")
        }
    }
}
