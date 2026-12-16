package br.com.jrlemedev.estagram.sessao

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.serialization.json.Json
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Guarda a sessão cifrada com AES-GCM; a chave fica no Android Keystore (não sai do aparelho e
 * não entra em backup). Se algo não decifra (chave perdida, dado adulterado), a sessão é descartada
 * e a pessoa entra de novo: falhar fechado.
 */
class ArmazemKeystore(contexto: Context) : ArmazemSessao {
    private val prefs = contexto.applicationContext.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }

    override fun ler(): Sessao? {
        val salvo = prefs.getString(CHAVE_DADOS, null) ?: return null
        return try {
            val bruto = Base64.decode(salvo, Base64.NO_WRAP)
            if (bruto.size <= TAMANHO_IV) return descartar()
            val iv = bruto.copyOfRange(0, TAMANHO_IV)
            val cifrado = bruto.copyOfRange(TAMANHO_IV, bruto.size)
            val cifra = Cipher.getInstance(TRANSFORMACAO)
            cifra.init(Cipher.DECRYPT_MODE, chave(), GCMParameterSpec(TAG_BITS, iv))
            cifra.updateAAD(AAD)
            json.decodeFromString(Sessao.serializer(), String(cifra.doFinal(cifrado), Charsets.UTF_8))
        } catch (_: Exception) {
            descartar()
        }
    }

    override fun gravar(sessao: Sessao) {
        val cifra = Cipher.getInstance(TRANSFORMACAO)
        cifra.init(Cipher.ENCRYPT_MODE, chave())
        cifra.updateAAD(AAD)
        val cifrado = cifra.doFinal(json.encodeToString(Sessao.serializer(), sessao).toByteArray(Charsets.UTF_8))
        val saida = cifra.iv + cifrado
        // commit (síncrono): a sessão renovada não pode se perder se o processo morrer logo depois.
        prefs.edit().putString(CHAVE_DADOS, Base64.encodeToString(saida, Base64.NO_WRAP)).commit()
    }

    override fun limpar() {
        prefs.edit().clear().commit()
    }

    private fun descartar(): Sessao? {
        limpar()
        return null
    }

    private fun chave(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gerador = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        gerador.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gerador.generateKey()
    }

    private companion object {
        const val ARQUIVO = "sessao_cifrada"
        const val CHAVE_DADOS = "d"
        const val KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "estagram_sessao_v1"
        const val TRANSFORMACAO = "AES/GCM/NoPadding"
        const val TAMANHO_IV = 12
        const val TAG_BITS = 128
        val AAD = "estagram:sessao:v1".toByteArray(Charsets.UTF_8)
    }
}
