package br.com.jrlemedev.estagram.push

import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** Firebase Cloud Messaging de verdade. Sem google-services.json neste build, `disponivel` é falso e nada acontece. */
class ProvedorTokenFirebase(private val contexto: android.content.Context) : ProvedorToken {
    private fun fcm(): FirebaseMessaging? = try {
        if (FirebaseApp.getApps(contexto).isEmpty()) null else FirebaseMessaging.getInstance()
    } catch (_: Exception) { null }

    override val disponivel: Boolean get() = fcm() != null

    override suspend fun obter(): String? = suspendCancellableCoroutine { k ->
        val f = fcm()
        if (f == null) { k.resume(null); return@suspendCancellableCoroutine }
        f.token.addOnCompleteListener { t -> if (k.isActive) k.resume(if (t.isSuccessful) t.result else null) }
    }

    override suspend fun apagar() {
        val f = fcm() ?: return
        suspendCancellableCoroutine { k -> f.deleteToken().addOnCompleteListener { if (k.isActive) k.resume(Unit) } }
    }

    override fun autoInicializar(ligar: Boolean) { fcm()?.isAutoInitEnabled = ligar }
}
