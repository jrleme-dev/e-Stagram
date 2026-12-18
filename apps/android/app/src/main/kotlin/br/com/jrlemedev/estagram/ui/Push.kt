package br.com.jrlemedev.estagram.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.push.ControladorPush
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

val LocalPush = compositionLocalOf<ControladorPush?> { null }

/** Liga ou desliga os avisos (push) neste aparelho. No Android 13 ou mais novo pede a permissão de notificações na hora de ligar. */
@Composable
fun ConfigPush() {
    val push = LocalPush.current ?: return
    val c = LocalCores.current
    val contexto = LocalContext.current
    val escopo = rememberCoroutineScope()
    var ligado by remember { mutableStateOf(push.ligado()) }
    var ocupado by remember { mutableStateOf(false) }
    var mensagem by remember { mutableStateOf<String?>(null) }

    fun ligar() {
        ocupado = true; mensagem = null
        escopo.launch {
            try {
                val ok = push.ligar()
                ligado = ok
                if (!ok) mensagem = "Não foi possível ativar os avisos neste aparelho agora."
            } catch (e: CancellationException) { throw e }
            catch (e: ErroApi) { ligado = false; mensagem = Mensagens.dePost(e) }
            finally { ocupado = false }
        }
    }
    val pedirPermissao = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { concedida ->
        if (concedida) ligar() else mensagem = "Sem a permissão de notificações o aparelho não mostra os avisos. Você pode permiti-la nas configurações do Android."
    }
    fun alternar(novo: Boolean) {
        if (!novo) {
            ligado = false; ocupado = true; mensagem = null
            escopo.launch { try { push.desligar() } finally { ocupado = false } }
            return
        }
        val precisa = Build.VERSION.SDK_INT >= 33 &&
            contexto.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        if (precisa) pedirPermissao.launch(Manifest.permission.POST_NOTIFICATIONS) else ligar()
    }

    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                .toggleable(value = ligado, role = Role.Switch, enabled = push.disponivel && !ocupado, onValueChange = ::alternar),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Receber avisos neste aparelho", Modifier.weight(1f), color = c.textPrimary)
            Switch(checked = ligado, onCheckedChange = null, enabled = push.disponivel && !ocupado)
        }
        Text(
            if (push.disponivel) "Novo seguidor, curtidas, comentários, menções e Instants, mesmo com o app fechado. O aviso mostra só quem fez o quê, nunca o conteúdo. Quais tipos receber, você escolhe na versão web."
            else "Os avisos no aparelho não estão disponíveis nesta versão do app.",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        mensagem?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall) }
    }
}
