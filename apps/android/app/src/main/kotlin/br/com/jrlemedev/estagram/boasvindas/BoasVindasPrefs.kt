package br.com.jrlemedev.estagram.boasvindas

import android.content.Context

/** Guarda só se as boas-vindas já foram vistas (não é dado pessoal nem segredo; fica fora do backup, ver regras_extracao). */
class BoasVindasPrefs(contexto: Context) {
    private val prefs = contexto.getSharedPreferences("boas_vindas", Context.MODE_PRIVATE)
    fun jaViu(): Boolean = prefs.getBoolean(CHAVE, false)
    fun marcarVisto() { prefs.edit().putBoolean(CHAVE, true).apply() }
    private companion object { const val CHAVE = "visto_v1" }
}
