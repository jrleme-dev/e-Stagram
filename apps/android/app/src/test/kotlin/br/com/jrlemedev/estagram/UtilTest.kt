package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.Jwt
import br.com.jrlemedev.estagram.sessao.Validacao
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.util.Base64

class UtilTest {
    private fun jwt(carga: String) = "e30." + Base64.getUrlEncoder().withoutPadding().encodeToString(carga.toByteArray()) + ".assinatura"

    @Test fun `jwt le o aal`() {
        assertEquals("aal2", Jwt.nivelAal(jwt("""{"aal":"aal2","sub":"x"}""")))
        assertEquals("aal1", Jwt.nivelAal(jwt("""{"aal":"aal1"}""")))
    }

    @Test fun `jwt malformado nao quebra`() {
        assertNull(Jwt.nivelAal("lixo"))
        assertNull(Jwt.nivelAal("a.b.c"))
        assertNull(Jwt.nivelAal(jwt("[1,2]")))
        assertNull(Jwt.nivelAal(""))
    }

    @Test fun `validacao de e-mail`() {
        assertTrue(Validacao.email("ana@empresa.com.br"))
        assertFalse(Validacao.email("ana@"))
        assertFalse(Validacao.email("ana empresa@x.com"))
        assertFalse(Validacao.email("a@b"))
        assertFalse(Validacao.email("a".repeat(300) + "@x.com"))
        assertEquals("ana@x.com", Validacao.normalizarEmail("  Ana@X.com "))
    }

    @Test fun `validacao de codigo e senha`() {
        assertTrue(Validacao.codigoTotp("012345"))
        assertFalse(Validacao.codigoTotp("12345"))
        assertFalse(Validacao.codigoTotp("12345a"))
        assertFalse(Validacao.codigoTotp("１２３４５６")) // dígitos de largura total não valem
        assertFalse(Validacao.senha(""))
        assertFalse(Validacao.senha("x".repeat(201)))
        assertTrue(Validacao.senha("x"))
    }

    @Test fun `tempo relativo`() {
        val agora = Instant.parse("2026-12-15T12:00:00Z")
        val z = ZoneId.of("America/Sao_Paulo")
        assertEquals("agora", Tempo.relativo("2026-12-15T11:59:30+00:00", agora, z))
        assertEquals("5 min", Tempo.relativo("2026-12-15T11:55:00+00:00", agora, z))
        assertEquals("3 h", Tempo.relativo("2026-12-15T09:00:00+00:00", agora, z))
        assertEquals("2 d", Tempo.relativo("2026-12-13T12:00:00+00:00", agora, z))
        assertEquals("01/12/2026", Tempo.relativo("2026-12-01T15:00:00+00:00", agora, z))
        assertEquals("", Tempo.relativo("quando?", agora, z))
    }
}
