package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.ui.ListaEmoji
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EmojiTest {
    @Test fun `acrescenta ao fim do texto`() {
        assertEquals("oi😀", ListaEmoji.acrescentar("oi", "😀", 600))
    }

    @Test fun `nao passa do limite do campo`() {
        assertEquals("abcd", ListaEmoji.acrescentar("abcd", "😀", 5))
    }

    @Test fun `grupos sem item repetido`() {
        val todos = ListaEmoji.grupos.flatMap { it.second }
        assertTrue(todos.size > 60)
        assertEquals(todos.size, todos.toSet().size)
    }
}
