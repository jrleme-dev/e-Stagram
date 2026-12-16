package br.com.jrlemedev.estagram.cache

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.PostFeed
import kotlinx.serialization.json.Json

/**
 * SQLite local. Cada linha guarda o post (ou o perfil) em JSON **cifrado**: o arquivo do banco, sozinho,
 * não mostra o conteúdo. Todas as consultas são parametrizadas (nada de SQL montado com texto de fora).
 * Qualquer linha que não decifra ou não lê é apagada e tratada como ausente.
 */
class CacheSqlite(contexto: Context, private val cifra: Cifra) :
    SQLiteOpenHelper(contexto.applicationContext, NOME, null, VERSAO), CacheLocal {

    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE feed_cache (usuario_id TEXT NOT NULL, aba TEXT NOT NULL, posicao INTEGER NOT NULL, " +
                "dados BLOB NOT NULL, salvo_em INTEGER NOT NULL, PRIMARY KEY (usuario_id, aba, posicao)) WITHOUT ROWID",
        )
        db.execSQL("CREATE TABLE perfil_cache (usuario_id TEXT PRIMARY KEY NOT NULL, dados BLOB NOT NULL, salvo_em INTEGER NOT NULL)")
    }

    override fun onUpgrade(db: SQLiteDatabase, antiga: Int, nova: Int) {
        // É só cópia: se o formato mudar, recria do zero e o servidor repõe.
        db.execSQL("DROP TABLE IF EXISTS feed_cache")
        db.execSQL("DROP TABLE IF EXISTS perfil_cache")
        onCreate(db)
    }

    override fun lerFeed(usuarioId: String, aba: AbaFeed, agoraMs: Long): FeedSalvo? = try {
        val db = readableDatabase
        val posts = ArrayList<PostFeed>()
        var salvoEm = 0L
        var ruim = false
        db.query(
            "feed_cache", arrayOf("posicao", "dados", "salvo_em"), "usuario_id = ? AND aba = ?",
            arrayOf(usuarioId, aba.valorApi), null, null, "posicao ASC",
        ).use { c ->
            while (c.moveToNext()) {
                val claro = cifra.decifrar(c.getBlob(1), aadFeed(usuarioId, aba, c.getInt(0)))
                val post = claro?.let { runCatching { json.decodeFromString(PostFeed.serializer(), String(it, Charsets.UTF_8)) }.getOrNull() }
                if (post == null) { ruim = true; break }
                posts += post
                salvoEm = c.getLong(2)
            }
        }
        when {
            ruim -> { apagarFeed(db, usuarioId, aba); null }
            posts.isEmpty() -> null
            agoraMs - salvoEm !in 0..CacheLocal.VALIDADE_MS -> { apagarFeed(db, usuarioId, aba); null }
            else -> FeedSalvo(posts, salvoEm)
        }
    } catch (_: Exception) {
        null
    }

    override fun gravarFeed(usuarioId: String, aba: AbaFeed, posts: List<PostFeed>, agoraMs: Long) {
        try {
            val db = writableDatabase
            db.beginTransaction()
            try {
                apagarFeed(db, usuarioId, aba)
                posts.take(CacheLocal.MAX_POSTS_POR_ABA).forEachIndexed { i, p ->
                    val claro = json.encodeToString(PostFeed.serializer(), p).toByteArray(Charsets.UTF_8)
                    val v = ContentValues().apply {
                        put("usuario_id", usuarioId)
                        put("aba", aba.valorApi)
                        put("posicao", i)
                        put("dados", cifra.cifrar(claro, aadFeed(usuarioId, aba, i)))
                        put("salvo_em", agoraMs)
                    }
                    db.insertOrThrow("feed_cache", null, v)
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        } catch (_: Exception) {
            // A cópia é só um adicional: falhar ao gravar nunca pode derrubar o app.
        }
    }

    override fun lerPerfil(usuarioId: String, agoraMs: Long): PerfilApp? = try {
        val db = readableDatabase
        var resultado: PerfilApp? = null
        var apagar = false
        db.query("perfil_cache", arrayOf("dados", "salvo_em"), "usuario_id = ?", arrayOf(usuarioId), null, null, null).use { c ->
            if (c.moveToFirst()) {
                val claro = cifra.decifrar(c.getBlob(0), aadPerfil(usuarioId))
                val perfil = claro?.let { runCatching { json.decodeFromString(PerfilApp.serializer(), String(it, Charsets.UTF_8)) }.getOrNull() }
                if (perfil == null || perfil.id != usuarioId || agoraMs - c.getLong(1) !in 0..CacheLocal.VALIDADE_MS) apagar = true
                else resultado = perfil
            }
        }
        if (apagar) db.delete("perfil_cache", "usuario_id = ?", arrayOf(usuarioId))
        resultado
    } catch (_: Exception) {
        null
    }

    override fun gravarPerfil(usuarioId: String, perfil: PerfilApp, agoraMs: Long) {
        try {
            val claro = json.encodeToString(PerfilApp.serializer(), perfil).toByteArray(Charsets.UTF_8)
            val v = ContentValues().apply {
                put("usuario_id", usuarioId)
                put("dados", cifra.cifrar(claro, aadPerfil(usuarioId)))
                put("salvo_em", agoraMs)
            }
            writableDatabase.insertWithOnConflict("perfil_cache", null, v, SQLiteDatabase.CONFLICT_REPLACE)
        } catch (_: Exception) {
        }
    }

    override fun limparTudo() {
        try {
            val db = writableDatabase
            db.delete("feed_cache", null, null)
            db.delete("perfil_cache", null, null)
        } catch (_: Exception) {
        }
    }

    private fun apagarFeed(db: SQLiteDatabase, usuarioId: String, aba: AbaFeed) {
        db.delete("feed_cache", "usuario_id = ? AND aba = ?", arrayOf(usuarioId, aba.valorApi))
    }

    private fun aadFeed(usuarioId: String, aba: AbaFeed, posicao: Int) =
        "estagram:cache:v1:feed:$usuarioId:${aba.valorApi}:$posicao".toByteArray(Charsets.UTF_8)

    private fun aadPerfil(usuarioId: String) = "estagram:cache:v1:perfil:$usuarioId".toByteArray(Charsets.UTF_8)

    private companion object {
        const val NOME = "estagram_cache.db"
        const val VERSAO = 1
    }
}
