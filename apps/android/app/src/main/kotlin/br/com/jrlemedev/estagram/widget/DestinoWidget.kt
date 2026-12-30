package br.com.jrlemedev.estagram.widget

import android.content.Context
import android.content.Intent
import br.com.jrlemedev.estagram.MainActivity
import br.com.jrlemedev.estagram.rede.AbaFeed

/** Para onde um toque no widget leva. Vai no Intent como texto e é conferido na chegada: só um UUID, uma aba conhecida ou "publicar". */
sealed interface DestinoWidget {
    data class Post(val id: String) : DestinoWidget
    data class Feed(val aba: AbaFeed) : DestinoWidget
    data object Publicar : DestinoWidget

    fun codificar(): String = when (this) {
        is Post -> "post:$id"
        is Feed -> "feed:${aba.valorApi}"
        Publicar -> "publicar"
    }

    companion object {
        private val POST = Regex("^post:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$")

        fun decodificar(v: String?): DestinoWidget? = when {
            v == null -> null
            v == "publicar" -> Publicar
            v.startsWith("feed:") -> AbaFeed.entries.firstOrNull { it.valorApi == v.removePrefix("feed:") }?.let(::Feed)
            else -> POST.matchEntire(v)?.groupValues?.get(1)?.let(::Post)
        }

        /** Volta para o app já aberto (SINGLE_TOP), sem recriar a tela nem perder o que a pessoa escrevia. */
        fun intent(contexto: Context, destino: DestinoWidget?): Intent = Intent(contexto, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .apply { destino?.let { putExtra(MainActivity.EXTRA_DESTINO, it.codificar()) } }
    }
}
