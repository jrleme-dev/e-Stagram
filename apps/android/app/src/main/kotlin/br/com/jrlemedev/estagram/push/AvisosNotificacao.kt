package br.com.jrlemedev.estagram.push

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Notification
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import br.com.jrlemedev.estagram.MainActivity
import br.com.jrlemedev.estagram.R

/** Mostra o aviso do push. Tocar nele abre o app; só o id de uma conversa (UUID conferido) vira destino, nada mais vindo do servidor. */
object AvisosNotificacao {
    private const val CANAL = "avisos"

    fun mostrar(contexto: Context, aviso: AvisoPush) {
        if (Build.VERSION.SDK_INT >= 33 && contexto.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val gerente = contexto.getSystemService(NotificationManager::class.java) ?: return
        gerente.createNotificationChannel(NotificationChannel(CANAL, "Avisos", NotificationManager.IMPORTANCE_DEFAULT))
        // Aviso de mensagem leva só o id da conversa (já conferido como UUID); o app confere de novo e o banco decide o acesso.
        val intencao = Intent(contexto, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        ValidacaoPush.conversa(aviso.caminho)?.let { intencao.putExtra(MainActivity.EXTRA_CONVERSA, it) }
        ValidacaoPush.evento(aviso.caminho)?.let { intencao.putExtra(MainActivity.EXTRA_EVENTO, it) }
        val abrir = PendingIntent.getActivity(contexto, aviso.tag.hashCode(), intencao, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(contexto, CANAL)
            .setSmallIcon(R.drawable.ic_notificacao)
            .setContentTitle("e-Stagram")
            .setContentText(aviso.corpo)
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .build()
        // Mesma tag = mesma notificação (um aviso novo do mesmo post substitui o anterior).
        gerente.notify(aviso.tag, 0, n)
    }
}
