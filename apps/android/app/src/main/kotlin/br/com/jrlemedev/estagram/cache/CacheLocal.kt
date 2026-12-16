package br.com.jrlemedev.estagram.cache

import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.PostFeed

/** Primeira página de uma aba do feed, como estava no servidor em [salvoEmMs] (milissegundos desde 1970). */
data class FeedSalvo(val posts: List<PostFeed>, val salvoEmMs: Long)

/**
 * Cópia local (SQLite) do que a pessoa já viu, para abrir o app sem internet.
 * Regras: tudo é por conta (usuarioId), nada vale para sempre e [limparTudo] roda em toda saída da conta.
 * O servidor continua sendo a fonte da verdade: a cópia só é mostrada enquanto a rede não responde.
 */
interface CacheLocal {
    fun lerFeed(usuarioId: String, aba: AbaFeed, agoraMs: Long): FeedSalvo?
    fun gravarFeed(usuarioId: String, aba: AbaFeed, posts: List<PostFeed>, agoraMs: Long)
    fun lerPerfil(usuarioId: String, agoraMs: Long): PerfilApp?
    fun gravarPerfil(usuarioId: String, perfil: PerfilApp, agoraMs: Long)
    fun limparTudo()

    companion object {
        /** Cópia mais velha que isto é descartada (guarda só o necessário, LGPD). */
        const val VALIDADE_MS = 14L * 24 * 60 * 60 * 1000

        /** Só a primeira página fica salva: basta para ler offline e limita o tamanho no aparelho. */
        const val MAX_POSTS_POR_ABA = 20
    }
}

/** Cópia em memória, para testes. */
class CacheEmMemoria : CacheLocal {
    private val feeds = HashMap<Pair<String, AbaFeed>, FeedSalvo>()
    private val perfis = HashMap<String, Pair<PerfilApp, Long>>()

    override fun lerFeed(usuarioId: String, aba: AbaFeed, agoraMs: Long): FeedSalvo? =
        feeds[usuarioId to aba]?.takeIf { agoraMs - it.salvoEmMs in 0..CacheLocal.VALIDADE_MS }

    override fun gravarFeed(usuarioId: String, aba: AbaFeed, posts: List<PostFeed>, agoraMs: Long) {
        feeds[usuarioId to aba] = FeedSalvo(posts.take(CacheLocal.MAX_POSTS_POR_ABA), agoraMs)
    }

    override fun lerPerfil(usuarioId: String, agoraMs: Long): PerfilApp? =
        perfis[usuarioId]?.takeIf { agoraMs - it.second in 0..CacheLocal.VALIDADE_MS }?.first

    override fun gravarPerfil(usuarioId: String, perfil: PerfilApp, agoraMs: Long) {
        perfis[usuarioId] = perfil to agoraMs
    }

    override fun limparTudo() {
        feeds.clear()
        perfis.clear()
    }
}
