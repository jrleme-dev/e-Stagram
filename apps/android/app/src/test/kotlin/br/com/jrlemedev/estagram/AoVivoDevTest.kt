package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.Jwt
import br.com.jrlemedev.estagram.rede.ResultadoEntrada
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Assume.assumeTrue
import org.junit.Test
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Teste CONTRA O PROJETO DEV do Supabase, com uma conta de teste. Só roda com ESTAGRAM_E2E_EMAIL e
 * ESTAGRAM_E2E_SENHA no ambiente (a conta é criada à parte, pelo convite); sem elas, é ignorado.
 * Nunca use uma conta real. Cobre login, perfil, feed, 2FA de verdade (TOTP calculado aqui) e sair.
 */
class AoVivoDevTest {
    private val email = System.getenv("ESTAGRAM_E2E_EMAIL").orEmpty()
    private val senha = System.getenv("ESTAGRAM_E2E_SENHA").orEmpty()
    private val url = "https://fcobditnjyivfesshxio.supabase.co"
    private val chave = "sb_publishable_Hi3PFRjDHiGWa-tX2scaoQ_iiVsbZ0H"
    private val http = OkHttpClient()
    private val json = Json { ignoreUnknownKeys = true }

    private fun api(armazem: ArmazemEmMemoria = ArmazemEmMemoria()) = SupabaseApi(url, chave, http, armazem)

    @Test fun `login, perfil, feed, 2FA e sair`() = runBlocking {
        assumeTrue("defina ESTAGRAM_E2E_EMAIL e ESTAGRAM_E2E_SENHA", email.isNotEmpty() && senha.isNotEmpty())

        // 1) Senha errada: erro genérico.
        try { api().entrar(email, "senha-errada-123"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.CREDENCIAIS, e.tipo) }

        // 2) Login sem 2FA, perfil ativo, feed das duas abas.
        val armazem = ArmazemEmMemoria()
        val a = api(armazem)
        val r = a.entrar(email, senha) as ResultadoEntrada.Pronto
        a.guardar(r.sessao)
        val perfil = a.perfil()
        assertTrue(perfil.ativo)
        assertEquals("aal1", Jwt.nivelAal(r.sessao.acesso))
        a.feed(AbaFeed.GERAL, null)
        a.feed(AbaFeed.SEGUINDO, null)

        // 3) Liga o 2FA de verdade (enroll + verify com TOTP calculado), usando o próprio app para verificar.
        val (fatorId, segredo) = inscrever(r.sessao.acesso)
        val aal2 = a.verificarMfa(fatorId, totp(segredo), r.sessao)
        assertEquals("aal2", Jwt.nivelAal(aal2.acesso))
        a.guardar(aal2)

        try {
            // 4) Novo login pede o código; código errado é recusado; o certo entra com aal2.
            val b = api()
            val pede = b.entrar(email, senha) as ResultadoEntrada.PrecisaMfa
            assertEquals(fatorId, pede.fatorId)
            try { b.verificarMfa(fatorId, "000000", pede.parcial); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.CODIGO_INVALIDO, e.tipo) }
            val sessao = entrarComCodigo(b, fatorId, segredo, pede.parcial)
            assertEquals("aal2", Jwt.nivelAal(sessao.acesso))
            b.guardar(sessao)
            b.feed(AbaFeed.GERAL, null)
            // 5) Renovação real do token.
            val c = api(ArmazemEmMemoria().also { it.gravar(sessao.copy(expiraEmS = 0)) })
            c.feed(AbaFeed.GERAL, null)
            assertNotNull(c.sessaoAtual)
            assertTrue(c.sessaoAtual!!.expiraEmS > System.currentTimeMillis() / 1000)
            // 6) Sair: limpa o aparelho.
            c.sair()
            assertEquals(null, c.sessaoAtual)
        } finally {
            // Limpeza: remove o fator para a conta de teste voltar a ficar sem 2FA.
            desinscrever(a.sessaoAtual!!.acesso, fatorId)
        }
    }

    private suspend fun entrarComCodigo(b: SupabaseApi, fatorId: String, segredo: String, parcial: br.com.jrlemedev.estagram.sessao.Sessao) = try {
        b.verificarMfa(fatorId, totp(segredo), parcial)
    } catch (e: ErroApi) {
        // O servidor pode recusar o mesmo código na mesma janela de 30 s: espera a próxima e tenta de novo.
        Thread.sleep(31_000)
        b.verificarMfa(fatorId, totp(segredo), parcial)
    }

    private fun inscrever(acesso: String): Pair<String, String> {
        val corpo = """{"factor_type":"totp","friendly_name":"teste-android-${System.currentTimeMillis()}"}"""
        val req = Request.Builder().url("$url/auth/v1/factors").header("apikey", chave).header("Authorization", "Bearer $acesso")
            .post(corpo.toRequestBody("application/json".toMediaType())).build()
        http.newCall(req).execute().use {
            assertTrue("enroll falhou: ${it.code}", it.isSuccessful)
            val o = json.parseToJsonElement(it.body.string()).jsonObject
            return o["id"]!!.jsonPrimitive.content to o["totp"]!!.jsonObject["secret"]!!.jsonPrimitive.content
        }
    }

    private fun desinscrever(acesso: String, fatorId: String) {
        val req = Request.Builder().url("$url/auth/v1/factors/$fatorId").header("apikey", chave).header("Authorization", "Bearer $acesso").delete().build()
        http.newCall(req).execute().close()
    }

    // TOTP (RFC 6238): HMAC-SHA1, passo de 30 s, 6 dígitos. Só para o teste.
    private fun totp(segredoBase32: String): String {
        val chaveBytes = base32(segredoBase32)
        val contador = System.currentTimeMillis() / 1000 / 30
        val msg = ByteArray(8) { i -> (contador shr (56 - 8 * i) and 0xff).toByte() }
        val mac = Mac.getInstance("HmacSHA1").apply { init(SecretKeySpec(chaveBytes, "HmacSHA1")) }.doFinal(msg)
        val o = mac.last().toInt() and 0x0f
        val n = ((mac[o].toInt() and 0x7f) shl 24) or ((mac[o + 1].toInt() and 0xff) shl 16) or ((mac[o + 2].toInt() and 0xff) shl 8) or (mac[o + 3].toInt() and 0xff)
        return (n % 1_000_000).toString().padStart(6, '0')
    }

    private fun base32(s: String): ByteArray {
        val alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        var bits = 0; var valor = 0
        val saida = java.io.ByteArrayOutputStream()
        for (ch in s.uppercase().filter { it != '=' && !it.isWhitespace() }) {
            valor = (valor shl 5) or alfabeto.indexOf(ch); bits += 5
            if (bits >= 8) { saida.write((valor shr (bits - 8)) and 0xff); bits -= 8 }
        }
        return saida.toByteArray()
    }
}
