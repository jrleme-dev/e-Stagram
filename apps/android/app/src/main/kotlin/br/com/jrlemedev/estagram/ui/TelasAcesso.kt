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
import androidx.compose.ui.semantics.LiveRegionMode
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
fun TelaEntrar(erro: String?, ocupado: Boolean, aoEntrar: (String, String) -> Unit) {
    // rememberSaveable só para o e-mail; a senha nunca é salva no estado da instância.
    var email by rememberSaveable { mutableStateOf("") }
    val senha = androidx.compose.foundation.text.input.rememberTextFieldState()
    Moldura("Entrar no e-Stagram") {
        OutlinedTextField(
            value = email, onValueChange = { email = it }, label = { Text("E-mail") }, singleLine = true,
            enabled = !ocupado, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next, autoCorrectEnabled = false),
        )
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        // Campo próprio para senha: o texto não pode ser copiado nem aparece em sugestões do teclado.
        OutlinedSecureTextField(
            state = senha, label = { Text("Senha") },
            enabled = !ocupado, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, autoCorrectEnabled = false),
            onKeyboardAction = { if (!ocupado) aoEntrar(email, senha.text.toString()) },
        )
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoEntrar(email, senha.text.toString()) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Entrar")
        }
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        Text(
            "O e-Stagram é fechado: a conta é criada pelo link de convite que você recebeu, na versão web.",
            style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary,
        )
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
