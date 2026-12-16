package br.com.jrlemedev.estagram.cache

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Cifra os dados antes de irem para o SQLite. [aad] amarra o dado ao seu lugar (conta, aba, posição). */
interface Cifra {
    fun cifrar(claro: ByteArray, aad: ByteArray): ByteArray

    /** Devolve null se não decifrar (chave perdida, dado adulterado ou trocado de lugar): falha fechada. */
    fun decifrar(dado: ByteArray, aad: ByteArray): ByteArray?
}

/** AES-256-GCM com chave no Android Keystore (não sai do aparelho, não entra em backup). */
class CifraKeystore : Cifra {
    override fun cifrar(claro: ByteArray, aad: ByteArray): ByteArray {
        val cifra = Cipher.getInstance(TRANSFORMACAO)
        cifra.init(Cipher.ENCRYPT_MODE, chave())
        cifra.updateAAD(aad)
        return cifra.iv + cifra.doFinal(claro)
    }

    override fun decifrar(dado: ByteArray, aad: ByteArray): ByteArray? = try {
        if (dado.size <= TAMANHO_IV) null else {
            val cifra = Cipher.getInstance(TRANSFORMACAO)
            cifra.init(Cipher.DECRYPT_MODE, chave(), GCMParameterSpec(TAG_BITS, dado.copyOfRange(0, TAMANHO_IV)))
            cifra.updateAAD(aad)
            cifra.doFinal(dado, TAMANHO_IV, dado.size - TAMANHO_IV)
        }
    } catch (_: Exception) {
        null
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
        const val KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "estagram_cache_v1"
        const val TRANSFORMACAO = "AES/GCM/NoPadding"
        const val TAMANHO_IV = 12
        const val TAG_BITS = 128
    }
}
