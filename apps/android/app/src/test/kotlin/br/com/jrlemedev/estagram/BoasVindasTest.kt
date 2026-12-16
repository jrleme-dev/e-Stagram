package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.boasvindas.PASSOS_BOAS_VINDAS
import br.com.jrlemedev.estagram.boasvindas.proximoPasso
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BoasVindasTest {
    @Test fun `tem quatro passos com texto`() {
        assertEquals(4, PASSOS_BOAS_VINDAS.size)
        //_BOAS_VINDAS.size)
        assertTrue(PASSOS_BOAS_VINDAS.all { it.titulo.isNotBlank() && it.texto.isNotBlank() })
    }

    @Test fun `proximo passo avanca e no ultimo conclui`() {
        assertEquals(1, proximoPasso(0))
        assertEquals(3, proximoPasso(2))
        assertNull(proximoPasso(3))
    }
}
