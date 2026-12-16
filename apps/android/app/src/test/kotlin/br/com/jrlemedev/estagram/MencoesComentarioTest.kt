package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import br.com.jrlemedev.estagram.rede.PaginaComentarios
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.SugestaoMencao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MencoesComentarioTest {
    private val pedidos = mutableListOf<String>()

    private val fonte = object : FontePosts {
        override suspend fun sugerirMencoes(consulta: String): List<SugestaoMencao> { pedidos += consulta; return listOf(SugestaoMencao("bob.silva", "Bob Silva")) }
        override suspend fun curtir(postId: String) = 0
        override suspend fun descurtir(postId: String) = 0
        override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(emptyList(), null)
        override suspend fun comentar(id: String, postId: String, texto: String) {}
        override suspend fun responder(id: String, postId: String, texto: String, respostaA: String) {}
        override suspend fun respostas(comentarioId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(emptyList(), null)
        override suspend fun removerComentario(id: String) {}
        override suspend fun editarPost(id: String, texto: String) {}
        override suspend fun removerPost(id: String) {}
        override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) {}
    }

    @Before fun antes() { Dispatchers.setMain(StandardTestDispatcher()) }
    @After fun depois() { Dispatchers.resetMain() }

    private fun vm() = PostViewModel(fonte, "p", PerfilApp("u-1", "ana", "Ana", "membro", "ativo"), {}, {})

    @Test fun `aplicar sugestao troca so o trecho do fim`() {
        val m = vm()
        assertEquals("oi @bob.silva ", m.aplicarSugestao("oi @bo", "bob.silva"))
        assertEquals("@bob.silva ", m.aplicarSugestao("@b", "bob.silva"))
        assertEquals("sem arroba", m.aplicarSugestao("sem arroba", "bob.silva"))
        assertEquals("a@b.com", m.aplicarSugestao("a@b.com", "x.yz"))
    }

    @Test fun `menção em comentario tem frase propria`() {
        val n = NotificacaoApp("1", "mencao", 1, "2026-01-01T00:00:00Z", false, "bob", "Bob", "11111111-1111-1111-1111-111111111111", "post", "oi @ana", null)
        assertEquals("Bob (@bob) marcou você em um comentário", TextoNotificacao.montar(n).frase)
    }
}
