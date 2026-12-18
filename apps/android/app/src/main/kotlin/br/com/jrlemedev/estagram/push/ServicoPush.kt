package br.com.jrlemedev.estagram.push

import br.com.jrlemedev.estagram.EstagramApp
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Recebe o push do Firebase. Só age se a pessoa ligou os avisos neste aparelho. */
class ServicoPush : FirebaseMessagingService() {
    private val escopo = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        val app = application as? EstagramApp ?: return
        escopo.launch { app.push.novoToken(token) }
    }

    override fun onMessageReceived(mensagem: RemoteMessage) {
        val app = application as? EstagramApp ?: return
        if (!app.push.ligado()) return
        val aviso = ValidacaoPush.aviso(mensagem.data) ?: return
        AvisosNotificacao.mostrar(this, aviso)
    }
}
