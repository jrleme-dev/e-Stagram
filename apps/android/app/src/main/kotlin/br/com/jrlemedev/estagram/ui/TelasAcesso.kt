package br.com.jrlemedev.estagram.ui

import br.com.jrlemedev.estagram.sessao.Validacao
import androidx.compose.ui.zIndex
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import br.com.jrlemedev.estagram.design.EstagramRadius
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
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
import androidx.compose.material3.OutlinedButton
import br.com.jrlemedev.estagram.design.EstagramBrand
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.OutlinedTextField
import br.com.jrlemedev.estagram.festivos.EstadoBotao
import br.com.jrlemedev.estagram.festivos.TelaPrevia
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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.clickable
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


/** Login v3: painel institucional (só em telas largas) + formulário com rótulos persistentes, ícones e validação no aparelho. O servidor decide a entrada. */
@Composable
fun TelaEntrar(
    erro: String?,
    ocupado: Boolean,
    emailInicial: String,
    lembrarInicial: Boolean,
    aoEntrar: (identificador: String, senha: String, lembrar: Boolean) -> Unit,
    aoEsqueceu: (emailDigitado: String) -> Unit,
    aviso: String? = null,
) {
    val c = LocalCores.current
    // rememberSaveable só para o e-mail; a senha nunca é salva no estado da instância.
    var email by rememberSaveable { mutableStateOf(emailInicial) }
    var lembrar by rememberSaveable { mutableStateOf(lembrarInicial) }
    var ver by rememberSaveable { mutableStateOf(false) }
    var erroEmail by androidx.compose.runtime.remember { mutableStateOf<String?>(null) }
    var erroSenha by androidx.compose.runtime.remember { mutableStateOf<String?>(null) }
    val senha = androidx.compose.foundation.text.input.rememberTextFieldState()
    val autofill = LocalAutofillManager.current
    val focoEmail = androidx.compose.runtime.remember { androidx.compose.ui.focus.FocusRequester() }
    val focoSenha = androidx.compose.runtime.remember { androidx.compose.ui.focus.FocusRequester() }
    // Valida no aparelho (campo vazio, formato do e-mail); sem regra de tamanho de senha: vale a política das contas existentes.
    val enviar = {
        val e = email.trim()
        val ee = if (e.isEmpty()) "Informe seu e-mail ou @usuário." else if (Validacao.identificador(e) == Validacao.Identificador.Invalido) "Informe um e-mail ou @usuário válido." else null
        val es = if (senha.text.isEmpty()) "Informe sua senha." else null
        erroEmail = ee; erroSenha = es
        if (ee != null) focoEmail.requestFocus()
        else if (es != null) focoSenha.requestFocus()
        else {
            aoEntrar(e, senha.text.toString(), lembrar)
            // Ao entrar, avisa o sistema: ele oferece salvar a senha no gerenciador (só se "Lembrar" estiver marcado).
            if (lembrar) autofill?.commit()
        }
    }
    val modo = if (ver) androidx.compose.foundation.text.input.TextObfuscationMode.Visible else androidx.compose.foundation.text.input.TextObfuscationMode.RevealLastTyped
    val forma12 = androidx.compose.foundation.shape.RoundedCornerShape(EstagramRadius.md.dp)
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding()) {
        val largo = maxWidth >= 760.dp
        Row(Modifier.fillMaxSize()) {
            if (largo) PainelInstitucional(Modifier.weight(1.04f).fillMaxSize())
            Box(Modifier.weight(1f).fillMaxSize()) {
                val controle = LocalControleTema.current
                val escuroAgora = when (controle.modo) { ModoTema.SISTEMA -> androidx.compose.foundation.isSystemInDarkTheme(); ModoTema.ESCURO -> true; ModoTema.CLARO -> false }
                Box(
                    Modifier.align(Alignment.TopEnd).zIndex(1f).padding(EstagramSpacing.s3.dp).size(EstagramBrand.targetDp.dp)
                        .clickable(role = Role.Button, onClickLabel = if (escuroAgora) "Mudar para o tema claro" else "Mudar para o tema escuro") {
                            controle.alterar(if (escuroAgora) ModoTema.CLARO else ModoTema.ESCURO)
                        },
                    contentAlignment = Alignment.Center,
                ) { androidx.compose.material3.Icon(if (escuroAgora) Icones.Sol else Icones.Lua, null, tint = c.textSecondary, modifier = Modifier.size(24.dp)) }
                Column(
                    Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = EstagramSpacing.s6.dp, vertical = EstagramSpacing.s8.dp),
                    verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Column(Modifier.widthIn(max = 400.dp).fillMaxWidth()) {
                        if (!largo) { LogoCompleto(38.dp); Spacer(Modifier.height(EstagramSpacing.s8.dp)) }
                        Text("Bem-vindo de volta!", style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Bold), color = c.textPrimary, modifier = Modifier.semantics { heading() })
                        Spacer(Modifier.height(EstagramSpacing.s2.dp))
                        Text("Entre com seu e-mail ou @usuário e a senha para continuar.", color = c.textSecondary, style = MaterialTheme.typography.bodyMedium)
                        Spacer(Modifier.height(EstagramSpacing.s6.dp))
                        if (aviso != null) Text(aviso, color = c.textPrimary, modifier = Modifier.padding(bottom = EstagramSpacing.s3.dp).semantics { liveRegion = LiveRegionMode.Polite })
                        if (erro != null) {
                            Row(
                                Modifier.fillMaxWidth().padding(bottom = EstagramSpacing.s4.dp).border(1.dp, c.statusError, forma12).background(c.bgRaised, forma12).padding(EstagramSpacing.s3.dp)
                                    .semantics { liveRegion = LiveRegionMode.Polite },
                            ) {
                                androidx.compose.material3.Icon(Icones.Info, null, tint = c.statusError, modifier = Modifier.size(20.dp))
                                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                                Text(erro, color = c.statusError, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        Text("E-mail ou @usuário", color = c.textPrimary, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(bottom = EstagramSpacing.s2.dp))
                        OutlinedTextField(
                            value = email, onValueChange = { email = it; if (erroEmail != null) erroEmail = null }, singleLine = true,
                            enabled = !ocupado, shape = forma12, isError = erroEmail != null, colors = coresCampo(),
                            placeholder = { Text("voce@exemplo.com ou @usuario") },
                            leadingIcon = { androidx.compose.material3.Icon(Icones.Email, null, modifier = Modifier.size(20.dp)) },
                            supportingText = erroEmail?.let { m -> { Text(m, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) } },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp).fileteFestivo(inset = 12.dp, naBase = true).focusRequester(focoEmail)
                                .semantics { contentType = ContentType.Username + ContentType.EmailAddress; contentDescription = "E-mail ou @usuário" },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next, autoCorrectEnabled = false),
                        )
                        Spacer(Modifier.height(EstagramSpacing.s3.dp))
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text("Senha", color = c.textPrimary, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
                            TextButton(onClick = { aoEsqueceu(email) }, enabled = !ocupado) { Text("Esqueceu sua senha?") }
                        }
                        // Campo próprio para senha: o texto não pode ser copiado nem aparece em sugestões do teclado.
                        OutlinedSecureTextField(
                            state = senha, textObfuscationMode = modo, enabled = !ocupado, shape = forma12, isError = erroSenha != null, colors = coresCampo(),
                            placeholder = { Text("Digite sua senha") },
                            leadingIcon = { androidx.compose.material3.Icon(Icones.Cadeado, null, modifier = Modifier.size(20.dp)) },
                            trailingIcon = {
                                Box(
                                    Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = if (ver) "Ocultar senha" else "Mostrar senha") { ver = !ver },
                                    contentAlignment = Alignment.Center,
                                ) { androidx.compose.material3.Icon(if (ver) Icones.OlhoOculto else Icones.Olho, null, modifier = Modifier.size(20.dp)) }
                            },
                            supportingText = erroSenha?.let { m -> { Text(m, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) } },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp).fileteFestivo(inset = 12.dp, naBase = true).focusRequester(focoSenha)
                                .semantics { contentType = ContentType.Password; contentDescription = "Senha" },
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, autoCorrectEnabled = false),
                            onKeyboardAction = { if (!ocupado) enviar() },
                        )
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                .toggleable(value = lembrar, enabled = !ocupado, role = Role.Checkbox, onValueChange = { lembrar = it }),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(checked = lembrar, onCheckedChange = null, enabled = !ocupado)
                            Text("Lembrar e-mail e senha", modifier = Modifier.padding(start = EstagramSpacing.s2.dp), color = c.textPrimary)
                        }
                        Text(
                            "O e-mail fica salvo neste aparelho. A senha só é guardada se o gerenciador de senhas do seu Android permitir; o e-Stagram não a grava.",
                            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                        )
                        Spacer(Modifier.height(EstagramSpacing.s5.dp))
                        Box {
                        Button(onClick = { enviar() }, enabled = !ocupado, shape = forma12, modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp)) {
                            if (ocupado) {
                                CircularProgressIndicator(Modifier.size(19.dp), strokeWidth = 2.dp, color = c.actionOnPrimary)
                                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                                Text("Processando…", fontWeight = FontWeight.Bold)
                            } else {
                                Text("Entrar", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                                androidx.compose.material3.Icon(Icones.Seta, null, modifier = Modifier.size(19.dp))
                            }
                        }
                        // Ação principal do login: enfeite da data no canto, só com o botão ativo (nunca ocupado).
                        EnfeiteBotao(if (ocupado) EstadoBotao.CARREGANDO else EstadoBotao.ATIVO, TelaPrevia.LOGIN, Modifier.align(Alignment.TopStart))
                        }
                        Row(Modifier.padding(top = EstagramSpacing.s4.dp), verticalAlignment = Alignment.CenterVertically) {
                            androidx.compose.material3.Icon(Icones.Pessoas, null, tint = c.actionLink, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(EstagramSpacing.s2.dp))
                            Text("Acesso exclusivo para convidados.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        }
                        Spacer(Modifier.height(EstagramSpacing.s3.dp))
                        Text(
                            "A conta é criada pelo link de convite que você recebeu, na versão web.",
                            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                        )
                    }
                }
            }
        }
    }
}

/** Painel de marca das telas largas: gradiente de tokens, mensagem e ilustração abstrata (decorativa, sem movimento contínuo). */
@Composable
private fun PainelInstitucional(modificador: Modifier) {
    val c = LocalCores.current
    Column(
        modificador.background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(c.selection, c.bgCanvas))).padding(EstagramSpacing.s8.dp),
    ) {
        LogoCompleto(43.dp)
        Spacer(Modifier.height(EstagramSpacing.s8.dp))
        Text(
            buildAnnotatedString {
                append("Mais perto de quem\nfaz parte do ")
                withStyle(SpanStyle(color = c.actionLink)) { append("seu dia.") }
            },
            style = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.ExtraBold), color = c.textPrimary,
            modifier = Modifier.semantics { heading() },
        )
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        Text("Converse, compartilhe momentos e mantenha seu grupo conectado em uma rede só para convidados.", color = c.textSecondary, modifier = Modifier.widthIn(max = 400.dp))
        androidx.compose.foundation.Canvas(Modifier.weight(1f).fillMaxWidth().clearAndSetSemantics { }) {
            val centro = androidx.compose.ui.geometry.Offset(size.width / 2f, size.height / 2f)
            val menor = minOf(size.width, size.height)
            for ((i, raio) in listOf(0.26f, 0.40f, 0.54f, 0.68f).withIndex()) {
                drawCircle(c.actionLink.copy(alpha = if (i == 3) 0.10f else 0.18f), radius = menor * raio / 1.2f, center = centro, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 1.dp.toPx()))
            }
            val lado = minOf(118.dp.toPx(), menor * 0.4f)
            drawRoundRect(c.actionPrimary, androidx.compose.ui.geometry.Offset(centro.x - lado / 2f, centro.y - lado / 2f), androidx.compose.ui.geometry.Size(lado, lado), androidx.compose.ui.geometry.CornerRadius(lado * 0.31f))
            for (dx in listOf(-0.18f, 0f, 0.18f)) drawCircle(c.actionOnPrimary, radius = lado * 0.05f, center = androidx.compose.ui.geometry.Offset(centro.x + lado * dx, centro.y))
        }
    }
}

/**
 * Sem e-mail: o administrador libera um código de 6 dígitos (uso único, 30 minutos) e passa ao membro. Aqui o membro
 * informa @usuário, código e a senha nova (com "Mostrar senha"). O servidor decide; o app só confere o formato.
 */
@Composable
fun TelaRecuperarSenha(
    usuarioInicial: String,
    erro: String?,
    ocupado: Boolean,
    pedidoEnviado: Boolean,
    aoAlterar: (usuario: String, codigo: String, nova: String, repita: String) -> Unit,
    aoPedir: (usuario: String) -> Unit,
    aoVoltar: () -> Unit,
) {
    var usuario by rememberSaveable { mutableStateOf(usuarioInicial) }
    var codigo by androidx.compose.runtime.remember { mutableStateOf("") }
    val nova = androidx.compose.foundation.text.input.rememberTextFieldState()
    val repita = androidx.compose.foundation.text.input.rememberTextFieldState()
    var ver by rememberSaveable { mutableStateOf(false) }
    val c = LocalCores.current
    val modo = if (ver) androidx.compose.foundation.text.input.TextObfuscationMode.Visible else androidx.compose.foundation.text.input.TextObfuscationMode.RevealLastTyped
    Moldura("Esqueceu a senha?") {
        Text(
            "Peça ao administrador do e-Stagram para liberar a troca da sua senha. Ele vai te passar um código de 6 dígitos, válido por 30 minutos e de uso único.",
            color = c.textSecondary,
        )
        Spacer(Modifier.height(EstagramSpacing.s4.dp))
        OutlinedTextField(
            value = usuario, onValueChange = { usuario = it.take(31) }, label = { Text("Seu @usuário") }, singleLine = true, enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.Username },
            keyboardOptions = KeyboardOptions(capitalization = androidx.compose.ui.text.input.KeyboardCapitalization.None, imeAction = ImeAction.Next, autoCorrectEnabled = false),
        )
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        Text("Código de 6 dígitos", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(EstagramSpacing.s2.dp))
        CampoCodigo(codigo, enabled = !ocupado, aoMudar = { codigo = it }, aoCompletar = {})
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        OutlinedSecureTextField(
            state = nova, label = { Text("Nova senha") }, textObfuscationMode = modo, enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.NewPassword },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next, autoCorrectEnabled = false),
        )
        Spacer(Modifier.height(EstagramSpacing.s3.dp))
        OutlinedSecureTextField(
            state = repita, label = { Text("Repita a nova senha") }, textObfuscationMode = modo, enabled = !ocupado,
            modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.NewPassword },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, autoCorrectEnabled = false),
            onKeyboardAction = { if (!ocupado) aoAlterar(usuario, codigo, nova.text.toString(), repita.text.toString()) },
        )
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(value = ver, role = Role.Checkbox, onValueChange = { ver = it }),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(checked = ver, onCheckedChange = null)
            Text("Mostrar senha", modifier = Modifier.padding(start = EstagramSpacing.s2.dp), color = c.textPrimary)
        }
        Erro(erro)
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Button(onClick = { aoAlterar(usuario, codigo, nova.text.toString(), repita.text.toString()) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()) {
            if (ocupado) CircularProgressIndicator(Modifier.height(EstagramSpacing.s5.dp), strokeWidth = 2.dp) else Text("Alterar senha")
        }
        Spacer(Modifier.height(EstagramSpacing.s5.dp))
        Text("Ainda não tem o código?", color = c.textPrimary, style = MaterialTheme.typography.titleSmall)
        Text(
            "Avise o administrador pelo e-Stagram (preencha o seu @usuário acima). Ele confirma que é você por outro canal e libera o código.",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        if (pedidoEnviado) {
            Text(
                "Pedido enviado. Se esse @usuário for de um membro, o administrador foi avisado. Combine com ele como receber o código.",
                color = c.textPrimary, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
        OutlinedButton(onClick = { aoPedir(usuario) }, enabled = !ocupado, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)) { Text("Avisar o administrador") }
        TextButton(onClick = aoVoltar, enabled = !ocupado, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Voltar") }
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
