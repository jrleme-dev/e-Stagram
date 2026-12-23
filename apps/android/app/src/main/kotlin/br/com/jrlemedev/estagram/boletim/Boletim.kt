package br.com.jrlemedev.estagram.boletim

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** Boletim de novidades (ticket 53): o banco devolve só o mais novo ainda não lido por quem pediu, com os itens do papel dela. */
data class ItemBoletim(val titulo: String, val texto: String)
data class Boletim(val id: String, val versao: String, val titulo: String, val resumo: String?, val nome: String, val itens: List<ItemBoletim>)

interface FonteBoletim {
    /** JSON cru de public.boletim_pendente() ("null" quando não há nada a mostrar). */
    suspend fun boletimPendente(): String
    suspend fun marcarBoletimLido(id: String)
}

/** Leitura estrita (mesmas regras da web): qualquer coisa fora do formato vira "sem boletim". O texto nunca é interpretado como HTML. */
object LogicaBoletim {
    private val UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    fun ehUuid(v: String) = UUID.matches(v)

    private fun JsonObject.texto(chave: String, max: Int): String? {
        val p = this[chave] as? JsonPrimitive ?: return null
        if (!p.isString) return null
        val s = p.contentOrNull ?: return null
        return s.takeIf { it.length in 1..max }
    }

    fun ler(bruto: String): Boletim? {
        val raiz = try { Json.parseToJsonElement(bruto) } catch (_: Exception) { return null }
        val b = raiz as? JsonObject ?: return null
        val id = b.texto("id", 36)?.takeIf { ehUuid(it) } ?: return null
        val versao = b.texto("versao", 40) ?: return null
        val titulo = b.texto("titulo", 80) ?: return null
        val nome = b.texto("nome", 120) ?: return null
        val resumoBruto = b["resumo"]
        val resumo = when (resumoBruto) {
            null, is JsonNull -> null
            else -> b.texto("resumo", 200) ?: return null
        }
        val lista = b["itens"] as? JsonArray ?: return null
        if (lista.size !in 1..20) return null
        val itens = lista.map { e ->
            val o = e as? JsonObject ?: return null
            ItemBoletim(o.texto("titulo", 60) ?: return null, o.texto("texto", 240) ?: return null)
        }
        return Boletim(id, versao, titulo, resumo, nome, itens)
    }

    /** "Maria Souza" -> "Maria". */
    fun primeiroNome(nome: String): String = nome.trim().split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotEmpty() } ?: nome
}
