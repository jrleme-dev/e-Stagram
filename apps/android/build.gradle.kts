plugins {
    id("com.android.application") version "9.2.1" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false
    id("org.jetbrains.kotlin.plugin.serialization") version "2.4.21" apply false
    // Lê o google-services.json (push pelo Firebase Cloud Messaging); aplicado no módulo só se o arquivo existir.
    id("com.google.gms.google-services") version "4.6.0" apply false
}
