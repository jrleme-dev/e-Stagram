package br.com.jrlemedev.estagram.rede

import java.util.Base64
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * Lê o nível de garantia (aal) do token SÓ para decidir o que mostrar na tela. Não valida assinatura:
 * quem exige 2FA de verdade é o banco (as funções de administrador checam o aal2 dentro delas).
 */
object Jwt {
    fun nivelAal(token: String): String? = try {
        val partes = token.split('.')
        if (partes.size != 3) null else {
            val carga = String(Base64.getUrlDecoder().decode(partes[1]), Charsets.UTF_8)
            (Json.parseToJsonElement(carga) as? JsonObject)?.get("aal")?.jsonPrimitive?.contentOrNull
        }
    } catch (_: Exception) {
        null
    }
}
