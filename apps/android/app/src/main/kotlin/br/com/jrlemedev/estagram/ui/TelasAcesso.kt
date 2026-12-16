package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalAutofillManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramSpacing

@Composable
private fun Moldura(titulo: String, conteudo: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s6.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(titulo, style = MaterialTheme.typography.headlineMedium, color = c.textPrimary)
        Spacer(Modifier.height(EstagramSpacing.s6.dp))
        conteudo()
    }
}

@Composable
private fun Erro(texto: String?) {
    if (texto == null) return
    // liveRegion: o leitor de tela anuncia o erro assim que ele aparece.
    Text(
        texto,
        color = LocalCores.current.statusError,
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.padding(top = EstagramSpacing.s3.dp).semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
fun TelaEntrar(
    erro: String?,
    ocupado: Boolean,
    emailInicial: String,
    lembrarInicial: Boolean,
    aoEntrar: (email: String, senha: String, lembrar: Boolean) -> Unit,
    aoEsqueceu: (emailDigitado: String) -> Unit,
) {
    // rememberSaveable só para o e-mail; a senha nunca é salva no estado da instância.
    var email by rememberSaveable { mutableStateOf(emailInicial) }
    var lembrar by rememberSaveable { mutableStateOf(lembrarInicial) }
    val senha = androidx.compose.foundation.text.input.rememberTextFieldState()
    val autofill = LocalAutofillManager.current
    // Ao entrar, avisa o sistema: ele oferece salvar a senha no gerenciador de senhas (só se "Lembrar" estiver marcado).
    val enviar = {
        aoEntrar(email, senha.text.toString(), lembrar)
        if (lembrar) autofill?.commit()
    }
    Moldura("Entrar no e-Stagram") {
        OutlinedTextField(
            value = email, onValueChange = { email = it }, label = { Text("E-mail") }, singleLine = true,
            enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.Username + ContentType.EmailAddress },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next, autoCorrectEnabled = false),
        )
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        // Campo próprio para senha: o texto não pode ser copiado nem aparece em sugestões do teclado.
        OutlinedSecureTextField(
            state = senha, label = { Text("Senha") },
            enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.Password },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, autoCorrectEnabled = false),
            onKeyboardAction = { if (!ocupado) enviar() },
        )
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp)
                .toggleable(value = lembrar, enabled = !ocupado, role = Role.Checkbox, onValueChange = { lembrar = it }),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(checked = lembrar, onCheckedChange = null, enabled = !ocupado)
            Text("Lembrar e-mail e senha", modifier = Modifier.padding(start = EstagramSpacing.s2.dp), color = LocalCores.current.textPrimary)
        }
        Text(
            "O e-mail fica salvo neste aparelho. A senha só é guardada se o gerenciador de senhas do seu Android permitir; o e-Stagram não a grava.",
            style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary,
        )
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { enviar() }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Entrar")
        }
        TextButton(onClick = { aoEsqueceu(email) }, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Esqueceu a senha?")
        }
        Spacer(Modifier.height(EstagramSpacing.s2.dp))
        Text(
            "O e-Stagram é fechado: a conta é criada pelo link de convite que você recebeu, na versão web.",
            style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary,
        )
    }
}

@Composable
fun TelaRecuperarSenha(
    emailInicial: String,
    erro: String?,
    ocupado: Boolean,
    enviado: Boolean,
    aoPedir: (String) -> Unit,
    aoVoltar: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf(emailInicial) }
    Moldura("Esqueceu a senha?") {
        if (enviado) {
            Text(
                br.com.jrlemedev.estagram.sessao.Mensagens.RECUPERACAO_ENVIADA,
                color = LocalCores.current.textPrimary,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
            Spacer(Modifier.height(EstagramSpacing.s5.dp))
            Button(onClick = aoVoltar, modifier = Modifier.fillMaxWidth()) { Text("Voltar para entrar") }
            return@Moldura
        }
        Text("Digite o e-mail da sua conta. Enviaremos um link para você criar uma senha nova.", color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        OutlinedTextField(
            value = email, onValueChange = { email = it }, label = { Text("E-mail") }, singleLine = true,
            enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.EmailAddress },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done, autoCorrectEnabled = false),
            keyboardActions = KeyboardActions(onDone = { if (!ocupado) aoPedir(email) }),
        )
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoPedir(email) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Enviar link")
        }
        TextButton(onClick = aoVoltar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Voltar") }
    }
}

@Composable
fun TelaMfa(erro: String?, ocupado: Boolean, aoConfirmar: (String) -> Unit, aoCancelar: () -> Unit) {
    var codigo by androidx.compose.runtime.remember { mutableStateOf("") }
    Moldura("Verificação em duas etapas") {
        Text("Digite o código de 6 dígitos do aplicativo autenticador.", color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        OutlinedTextField(
            value = codigo, onValueChange = { codigo = it.filter(Char::isDigit).take(6) }, label = { Text("Código") },
            singleLine = true, enabled = !ocupado, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done, autoCorrectEnabled = false),
            keyboardActions = KeyboardActions(onDone = { if (!ocupado) aoConfirmar(codigo) }),
        )
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoConfirmar(codigo) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Confirmar")
        }
        TextButton(onClick = aoCancelar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Voltar") }
    }
}

@Composable
fun TelaCarregando() {
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator()
    }
}

@Composable
fun TelaSemConexao(tentando: Boolean, aoTentar: () -> Unit, aoSair: () -> Unit) {
    Moldura("Sem conexão") {
        Text("Não foi possível falar com o servidor. Sua conta continua conectada neste aparelho.", color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = aoTentar, enabled = !tentando, modifier = Modifier.fillMaxWidth()) { Text("Tentar de novo") }
        TextButton(onClick = aoSair, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Sair") }
    }
}
