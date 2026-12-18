package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import br.com.jrlemedev.estagram.design.EstagramRadius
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
private fun Moldura(
    titulo: String, centralizar: Boolean = false, icone: androidx.compose.ui.graphics.vector.ImageVector? = null,
    conteudo: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit,
) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s6.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        if (icone != null) {
            androidx.compose.material3.Icon(icone, null, tint = c.actionPrimary, modifier = Modifier.size(48.dp).align(Alignment.CenterHorizontally))
            Spacer(Modifier.height(EstagramSpacing.s3.dp))
        }
        Text(
            titulo, style = MaterialTheme.typography.headlineMedium, color = c.textPrimary,
            textAlign = if (centralizar) androidx.compose.ui.text.style.TextAlign.Center else null, modifier = Modifier.fillMaxWidth().semantics { heading() },
        )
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
    aviso: String? = null,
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
        if (aviso != null) {
            Text(aviso, color = LocalCores.current.textPrimary, modifier = Modifier.padding(bottom = EstagramSpacing.s3.dp).semantics { liveRegion = LiveRegionMode.Polite })
        }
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
    aoConfirmarCodigo: (String) -> Unit,
    aoPedirOutro: (String) -> Unit,
    aoVoltar: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf(emailInicial) }
    var codigo by androidx.compose.runtime.remember { mutableStateOf("") }
    val c = LocalCores.current
    if (enviado) {
        // Mesma tela da verificação em duas etapas: seis caixas e "Confirmar código".
        Moldura("Confirme o código", centralizar = true, icone = Icones.Escudo) {
            Text(
                br.com.jrlemedev.estagram.sessao.Mensagens.RECUPERACAO_ENVIADA,
                color = c.textSecondary, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
            )
            Spacer(Modifier.height(EstagramSpacing.s5.dp))
            CampoCodigo(codigo, enabled = !ocupado, aoMudar = { codigo = it }, aoCompletar = { if (!ocupado) aoConfirmarCodigo(it) })
            Erro(erro)
            Spacer(Modifier.height(EstagramSpacing.s5.dp))
            Button(onClick = { aoConfirmarCodigo(codigo) }, enabled = !ocupado && codigo.length == 6, modifier = Modifier.fillMaxWidth()) {
                if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Confirmar código")
            }
            TextButton(onClick = { aoPedirOutro(emailInicial) }, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Pedir outro código") }
            TextButton(onClick = aoVoltar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Voltar para entrar") }
        }
        return
    }
    Moldura("Esqueceu a senha?") {
        Text("Digite o e-mail da sua conta. Enviaremos um código de 6 dígitos para confirmar que ela é sua.", color = c.textSecondary)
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
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Enviar código")
        }
        TextButton(onClick = aoVoltar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Voltar") }
    }
}

/** Nova senha (depois do código do e-mail): Nova senha, Repita, Mostrar senha e, se a conta tem 2FA, o código do aplicativo. */
@Composable
fun TelaNovaSenha(
    pedeCodigo2fa: Boolean,
    erro: String?,
    ocupado: Boolean,
    aoAlterar: (nova: String, repita: String, codigo2fa: String) -> Unit,
    aoCancelar: () -> Unit,
) {
    val nova = androidx.compose.foundation.text.input.rememberTextFieldState()
    val repita = androidx.compose.foundation.text.input.rememberTextFieldState()
    var ver by rememberSaveable { mutableStateOf(false) }
    var codigo2fa by androidx.compose.runtime.remember { mutableStateOf("") }
    val modo = if (ver) androidx.compose.foundation.text.input.TextObfuscationMode.Visible else androidx.compose.foundation.text.input.TextObfuscationMode.RevealLastTyped
    Moldura("Criar nova senha") {
        Text("Escolha uma senha nova (de 8 a 72 caracteres). Ao salvar, você sai de todos os aparelhos e volta para entrar.", color = LocalCores.current.textSecondary)
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        OutlinedSecureTextField(
            state = nova, label = { Text("Nova senha") }, textObfuscationMode = modo, enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.NewPassword },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next, autoCorrectEnabled = false),
        )
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        OutlinedSecureTextField(
            state = repita, label = { Text("Repita a nova senha") }, textObfuscationMode = modo, enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.NewPassword },
            keyboardOptions = KeyboardOptions(imeAction = if (pedeCodigo2fa) ImeAction.Next else ImeAction.Done, autoCorrectEnabled = false),
            onKeyboardAction = { if (!ocupado && !pedeCodigo2fa) aoAlterar(nova.text.toString(), repita.text.toString(), "") },
        )
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(value = ver, role = Role.Checkbox, onValueChange = { ver = it }),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(checked = ver, onCheckedChange = null)
            Text("Mostrar senha", modifier = Modifier.padding(start = EstagramSpacing.s2.dp), color = LocalCores.current.textPrimary)
        }
        if (pedeCodigo2fa) {
            Spacer(Modifier.height(EstagramSpacing.s2.dp))
            OutlinedTextField(
                value = codigo2fa, onValueChange = { codigo2fa = it.filter(Char::isDigit).take(6) }, singleLine = true, enabled = !ocupado,
                label = { Text("Código do aplicativo (2FA)") },
                modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done, autoCorrectEnabled = false),
            )
        }
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoAlterar(nova.text.toString(), repita.text.toString(), codigo2fa) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Alterar senha")
        }
        TextButton(onClick = aoCancelar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Cancelar") }
    }
}

@Composable
fun TelaMfa(erro: String?, ocupado: Boolean, aoConfirmar: (String) -> Unit, aoCancelar: () -> Unit) {
    var codigo by androidx.compose.runtime.remember { mutableStateOf("") }
    val c = LocalCores.current
    // Layout da prancha: escudo, título e texto centralizados, seis caixas para o código e o botão "Verificar".
    Moldura("Verificação em duas etapas", centralizar = true, icone = Icones.Escudo) {
        Text("Digite o código de 6 dígitos do seu aplicativo autenticador.", color = c.textSecondary, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        CampoCodigo(codigo, enabled = !ocupado, aoMudar = { codigo = it }, aoCompletar = { if (!ocupado) aoConfirmar(it) })
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoConfirmar(codigo) }, enabled = !ocupado && codigo.length == 6, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Verificar")
        }
        TextButton(onClick = aoCancelar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Cancelar e sair") }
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

/**
 * Código de 6 dígitos em seis caixas. Por baixo é um único campo de texto (aceita colar e o código vindo do
 * preenchimento automático do aparelho); as caixas só desenham os dígitos. Ao completar, chama `aoCompletar`.
 */
@Composable
private fun CampoCodigo(codigo: String, enabled: Boolean, aoMudar: (String) -> Unit, aoCompletar: (String) -> Unit) {
    val c = LocalCores.current
    val foco = androidx.compose.runtime.remember { androidx.compose.ui.focus.FocusRequester() }
    androidx.compose.runtime.LaunchedEffect(Unit) { runCatching { foco.requestFocus() } }
    androidx.compose.foundation.text.BasicTextField(
        value = codigo,
        onValueChange = { novo ->
            val limpo = novo.filter(Char::isDigit).take(6)
            aoMudar(limpo)
            if (limpo.length == 6 && limpo != codigo) aoCompletar(limpo)
        },
        enabled = enabled,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done, autoCorrectEnabled = false),
        keyboardActions = KeyboardActions(onDone = { if (codigo.length == 6) aoCompletar(codigo) }),
        textStyle = MaterialTheme.typography.headlineSmall.copy(color = c.textPrimary, textAlign = androidx.compose.ui.text.style.TextAlign.Center),
        cursorBrush = androidx.compose.ui.graphics.SolidColor(c.textPrimary),
        modifier = Modifier.fillMaxWidth().focusRequester(foco).semantics { contentType = ContentType.SmsOtpCode; contentDescription = "Código de 6 dígitos" },
        decorationBox = {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp, Alignment.CenterHorizontally)) {
                repeat(6) { i ->
                    val ativa = enabled && i == codigo.length.coerceAtMost(5)
                    androidx.compose.foundation.layout.Box(
                        Modifier.weight(1f).widthIn(max = 52.dp).height(56.dp)
                            .background(c.bgSurface, androidx.compose.foundation.shape.RoundedCornerShape(EstagramRadius.md.dp))
                            .border(if (ativa) 2.dp else 1.dp, if (ativa) c.actionPrimary else c.borderControl, androidx.compose.foundation.shape.RoundedCornerShape(EstagramRadius.md.dp)),
                        contentAlignment = Alignment.Center,
                    ) { Text(codigo.getOrNull(i)?.toString().orEmpty(), style = MaterialTheme.typography.headlineSmall, color = c.textPrimary) }
                }
            }
        },
    )
}
