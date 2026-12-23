package br.com.jrlemedev.estagram.ui

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrlemedev.estagram.BuildConfig
import br.com.jrlemedev.estagram.admin.RotulosAdmin
import br.com.jrlemedev.estagram.agenda.LogicaPermissoes
import br.com.jrlemedev.estagram.agenda.Permissao
import br.com.jrlemedev.estagram.agenda.PessoaComPermissoes
import br.com.jrlemedev.estagram.admin.ValidacaoAdmin
import br.com.jrlemedev.estagram.admin.deAdmin
import br.com.jrlemedev.estagram.configuracoes.ValidacaoPerfil
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.AcaoMembroAdmin
import br.com.jrlemedev.estagram.rede.ConviteAdminApp
import br.com.jrlemedev.estagram.rede.DenunciaAdminApp
import br.com.jrlemedev.estagram.rede.RecorteMensagemApp
import br.com.jrlemedev.estagram.eventos.deEvento
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteAdmin
import br.com.jrlemedev.estagram.rede.MembroAdminApp
import br.com.jrlemedev.estagram.rede.RegistroAuditoriaApp
import br.com.jrlemedev.estagram.rede.TicketAdminApp
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant

val LocalAdmin = compositionLocalOf<FonteAdmin?> { null }

private val ABAS = listOf("Membros", "Denúncias", "Convites", "Tickets", "Auditoria", "Manutenção", "Organizadores", "Temas")

/** Administração no app: mesmas seções da web. Toda ação passa pelas funções admin_* do banco (administrador com 2FA). */
@Composable
fun TelaAdmin(aoVoltar: () -> Unit, buscaInicial: String = "") {
    val fonte = LocalAdmin.current ?: run { aoVoltar(); return }
    val c = LocalCores.current
    var aba by rememberSaveable { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text("Administração", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            ABAS.forEachIndexed { i, nome -> FilterChip(selected = aba == i, onClick = { aba = i }, label = { Text(nome) }) }
        }
        when (aba) {
            0 -> SecaoMembros(fonte, buscaInicial)
            1 -> SecaoDenuncias(fonte)
            2 -> SecaoConvites(fonte)
            3 -> SecaoTickets(fonte)
            4 -> SecaoAuditoria(fonte)
            5 -> SecaoManutencao(fonte)
            6 -> SecaoOrganizadores()
            else -> SecaoTemas()
        }
    }
}

// --- Utilitários ---

private sealed interface Carga<out T> {
    data object Carregando : Carga<Nothing>
    data class Erro(val mensagem: String) : Carga<Nothing>
    data class Ok<T>(val valor: T) : Carga<T>
}

private fun mensagemDe(e: Exception): String = if (e is ErroApi) Mensagens.deAdmin(e) else Mensagens.GENERICO

@Composable
private fun <T> Carregar(chave: Any?, buscar: suspend () -> T, conteudo: @Composable (T, () -> Unit) -> Unit) {
    val c = LocalCores.current
    var recarga by remember { mutableIntStateOf(0) }
    var estado by remember(chave) { mutableStateOf<Carga<T>>(Carga.Carregando) }
    LaunchedEffect(chave, recarga) {
        try { estado = Carga.Ok(buscar()) }
        catch (e: CancellationException) { throw e }
        catch (e: Exception) { estado = Carga.Erro(mensagemDe(e)) }
    }
    when (val e = estado) {
        Carga.Carregando -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
        is Carga.Erro -> Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Text(e.mensagem, color = c.statusError)
            OutlinedButton(onClick = { recarga++ }) { Text("Tentar de novo") }
        }
        is Carga.Ok -> conteudo(e.valor) { recarga++ }
    }
}

private fun quando(iso: String): String = runCatching { Tempo.relativo(iso, Instant.now()) }.getOrDefault("")

@Composable
private fun Cartao(conteudo: @Composable () -> Unit) {
    val c = LocalCores.current
    Column(
        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp),
    ) { conteudo() }
}

@Composable
private fun Meta(texto: String) { Text(texto, style = MaterialTheme.typography.bodySmall, color = LocalCores.current.textSecondary) }

/** Janela que pede o motivo (vai para a auditoria). Ações sem volta pedem também a confirmação marcada. */
@Composable
private fun DialogoMotivo(
    titulo: String, texto: String, rotulo: String, confirmacao: String? = null,
    extra: @Composable () -> Unit = {}, aoConfirmar: suspend (String) -> Unit, aoFechar: () -> Unit,
) {
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var motivo by remember { mutableStateOf("") }
    var confirmado by remember { mutableStateOf(false) }
    var ocupado by remember { mutableStateOf(false) }
    var erro by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!ocupado) aoFechar() },
        title = { Text(titulo) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                if (texto.isNotEmpty()) Text(texto, color = c.textPrimary)
                extra()
                OutlinedTextField(
                    value = motivo, onValueChange = { motivo = it.take(ValidacaoAdmin.MOTIVO_MAX) }, enabled = !ocupado,
                    label = { Text("Motivo (vai para a auditoria)") }, minLines = 2, modifier = Modifier.fillMaxWidth(),
                )
                if (confirmacao != null) {
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                            .toggleable(value = confirmado, role = Role.Checkbox, enabled = !ocupado) { confirmado = it },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(checked = confirmado, onCheckedChange = null)
                        Text(confirmacao, Modifier.padding(start = EstagramSpacing.s2.dp), color = c.textPrimary)
                    }
                }
                erro?.let { Text(it, color = c.statusError, modifier = Modifier.semantics { contentDescription = "Erro: $it" }) }
            }
        },
        confirmButton = {
            Button(enabled = !ocupado, onClick = {
                when {
                    !ValidacaoAdmin.motivoOk(motivo) -> erro = ValidacaoAdmin.ERRO_MOTIVO
                    confirmacao != null && !confirmado -> erro = "Marque a confirmação para continuar."
                    else -> {
                        ocupado = true; erro = null
                        escopo.launch {
                            try { aoConfirmar(motivo.trim()); aoFechar() }
                            catch (e: CancellationException) { throw e }
                            catch (e: Exception) { erro = mensagemDe(e); ocupado = false }
                        }
                    }
                }
            }) { Text(if (ocupado) "Enviando…" else rotulo) }
        },
        dismissButton = { TextButton(onClick = aoFechar, enabled = !ocupado) { Text("Cancelar") } },
    )
}

// --- Membros e pedidos de troca de senha ---

@Composable
private fun SecaoMembros(fonte: FonteAdmin, buscaInicial: String) {
    val c = LocalCores.current
    var campo by rememberSaveable { mutableStateOf(buscaInicial) }
    var busca by rememberSaveable { mutableStateOf(buscaInicial) }
    var versao by remember { mutableIntStateOf(0) }
    var acao by remember { mutableStateOf<Pair<MembroAdminApp, AcaoMembroAdmin?>?>(null) } // null na ação = liberar senha
    var codigo by remember { mutableStateOf<Pair<String, String>?>(null) } // usuário e código, exibido uma vez
    var aviso by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = campo, onValueChange = { campo = it.take(40) }, singleLine = true, modifier = Modifier.weight(1f),
                label = { Text("Nome, @usuário ou e-mail") },
            )
            Button(onClick = { busca = campo.trim(); versao++ }) { Text("Buscar") }
        }
        aviso?.let { Text(it, color = c.textPrimary) }
        Carregar(Triple(busca, versao, 0), { fonte.pedidosSenha() to fonte.listarMembros(busca) }) { (pedidos, membros), _ ->
            LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                if (pedidos.isNotEmpty()) {
                    item {
                        Cartao {
                            Text("Pedidos de troca de senha (${pedidos.size})", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                            pedidos.forEach { p ->
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text("${p.nome} (@${p.usuario})", color = c.textPrimary)
                                        Meta("pediu ${quando(p.criadoEm)}. Confirme por outro canal que é a pessoa.")
                                    }
                                    TextButton(onClick = { campo = p.usuario; busca = p.usuario; versao++ }) { Text("Abrir") }
                                }
                            }
                        }
                    }
                }
                if (membros.isEmpty()) item { Text("Ninguém encontrado.", color = c.textSecondary) }
                items(membros, key = { it.id }) { m ->
                    Cartao {
                        Text("${m.nome} (@${m.usuario})" + if (m.papel == "admin") " · admin" else "", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                        Meta(if (m.anonimizado) "e-mail anonimizado" else m.email)
                        Meta("${RotulosAdmin.status(m.status)}${if (m.anonimizado) " · anonimizado" else ""} · ${m.posts} posts · ${m.denunciasAbertas} denúncias abertas")
                        val opcoes = acoesDisponiveis(m)
                        if (opcoes.isNotEmpty()) {
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                                opcoes.forEach { a ->
                                    OutlinedButton(onClick = { acao = m to a }) { Text(a?.rotulo ?: "Liberar troca de senha") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    acao?.let { (m, a) ->
        if (a == null) {
            DialogoMotivo(
                titulo = "Liberar troca de senha",
                texto = "Gera um código de 6 dígitos para @${m.usuario}: vale 30 minutos e só uma vez. Confirme por outro canal que é mesmo a pessoa antes de passar o código.",
                rotulo = "Gerar código",
                aoConfirmar = { motivo -> codigo = m.usuario to fonte.liberarTrocaSenha(m.id, motivo); versao++ },
                aoFechar = { acao = null },
            )
        } else {
            DialogoMotivo(
                titulo = "${a.rotulo} @${m.usuario}", texto = a.texto, rotulo = a.rotulo,
                confirmacao = if (a.perigosa) "Entendi e quero ${a.rotulo.lowercase()} @${m.usuario}." else null,
                aoConfirmar = { motivo -> fonte.moderarMembro(a, m.id, motivo); aviso = "Feito. A ação foi registrada na auditoria."; versao++ },
                aoFechar = { acao = null },
            )
        }
    }
    codigo?.let { (usuario, cod) ->
        AlertDialog(
            onDismissRequest = { codigo = null },
            title = { Text("Código para @$usuario") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    Text(
                        cod, fontSize = 36.sp, fontWeight = FontWeight.Bold, letterSpacing = 8.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Código ${cod.toList().joinToString(" ")}" },
                    )
                    Text(
                        "O membro abre \"Esqueceu a senha?\" na tela de entrada, informa o @usuário, este código e a senha nova. " +
                            "Depois de fechar esta janela o código não aparece mais; gere outro se precisar.",
                        color = LocalCores.current.textSecondary,
                    )
                }
            },
            confirmButton = { Button(onClick = { codigo = null }) { Text("Fechar") } },
        )
    }
}

/** Mesma regra da web (AcoesMembro): null = liberar troca de senha. Apagar a conta por completo continua só na web. */
internal fun acoesDisponiveis(m: MembroAdminApp): List<AcaoMembroAdmin?> = when {
    m.papel == "admin" -> emptyList()
    m.status == "ativo" -> listOf(null, AcaoMembroAdmin.SUSPENDER, AcaoMembroAdmin.DESATIVAR)
    m.status == "suspenso" -> listOf(AcaoMembroAdmin.REATIVAR, AcaoMembroAdmin.DESATIVAR)
    else -> if (m.anonimizado) emptyList() else listOf(AcaoMembroAdmin.REATIVAR, AcaoMembroAdmin.ANONIMIZAR)
}

// --- Denúncias ---

@Composable
private fun SecaoDenuncias(fonte: FonteAdmin) {
    val c = LocalCores.current
    var status by rememberSaveable { mutableStateOf("aberta") }
    var versao by remember { mutableIntStateOf(0) }
    var resolver by remember { mutableStateOf<DenunciaAdminApp?>(null) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            listOf("aberta" to "Abertas", "procedente" to "Procedentes", "improcedente" to "Improcedentes").forEach { (v, r) ->
                FilterChip(selected = status == v, onClick = { status = v }, label = { Text(r) })
            }
        }
        Carregar(status to versao, { fonte.listarDenuncias(status) }) { lista, _ ->
            if (lista.isEmpty()) Text("Nenhuma denúncia nesta situação.", color = c.textSecondary)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                items(lista, key = { it.id }) { d ->
                    Cartao {
                        Text("${RotulosAdmin.ALVO[d.tipo] ?: "Item"} de ${d.alvoNome} (@${d.alvoUsuario})", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                        Meta("${RotulosAdmin.MOTIVO_DENUNCIA[d.motivo] ?: "Outro motivo"} · ${quando(d.criadaEm)}" + (d.denunciante?.let { " · por @$it" } ?: "") + if (d.abertas > 1) " · ${d.abertas} abertas" else "")
                        d.trecho?.let { Text(it, color = c.textPrimary) }
                        if (d.tipo == "mensagem") {
                            if (d.removido) Meta("Recorte indisponível (expirou ou foi apagado).") else RecorteDenunciado(fonte, d.id)
                        }
                        d.detalhe?.let { Meta("Detalhe: $it") }
                        if (d.removido && d.tipo != "mensagem") Meta("Conteúdo já removido.")
                        d.resolucao?.let { Meta("Resolução: $it") }
                        if (d.status == "aberta") OutlinedButton(onClick = { resolver = d }) { Text("Resolver") }
                    }
                }
            }
            resolver?.let { d ->
                var procedente by remember { mutableStateOf(false) }
                var acao by remember { mutableStateOf("nenhuma") }
                DialogoMotivo(
                    titulo = "Resolver denúncia", texto = "", rotulo = "Resolver",
                    extra = {
                        Column(Modifier.selectableGroup()) {
                            OpcaoRadio("Improcedente (nada a fazer)", !procedente) { procedente = false }
                            OpcaoRadio("Procedente", procedente) { procedente = true }
                            if (procedente) RotulosAdmin.ACAO_DENUNCIA.forEach { (v, r) ->
                                OpcaoRadio("   " + if (v == "remover_conteudo" && d.tipo == "mensagem") "Apagar a mensagem denunciada" else r, acao == v) { acao = v }
                            }
                        }
                    },
                    aoConfirmar = { motivo -> fonte.resolverDenuncia(d.id, procedente, acao, motivo); versao++ },
                    aoFechar = { resolver = null },
                )
            }
        }
    }
}

/** Admin: só o recorte da mensagem denunciada. Cada toque é uma leitura registrada na auditoria. O texto vai como texto puro. */
@Composable
private fun RecorteDenunciado(fonte: FonteAdmin, denunciaId: String) {
    val c = LocalCores.current
    var estado by remember(denunciaId) { mutableStateOf<Carga<RecorteMensagemApp>?>(null) }
    val escopo = rememberCoroutineScope()
    val r = (estado as? Carga.Ok)?.valor
    if (r == null) {
        OutlinedButton(onClick = {
            estado = Carga.Carregando
            escopo.launch {
                estado = try { Carga.Ok(fonte.lerRecorteMensagem(denunciaId)) }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { Carga.Erro(mensagemDe(e)) }
            }
        }, enabled = estado != Carga.Carregando) { Text("Ler recorte (fica registrado na auditoria)") }
        (estado as? Carga.Erro)?.let { Text(it.mensagem, color = c.statusError) }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        r.mensagens.forEach { m ->
            val alvo = m.id == r.denunciada
            Column(
                Modifier.fillMaxWidth()
                    .border(if (alvo) 2.dp else 1.dp, if (alvo) c.statusError else c.borderControl, RoundedCornerShape(8.dp))
                    .padding(EstagramSpacing.s2.dp),
            ) {
                Meta("@${m.autor} · ${quando(m.criadaEm)}" + if (alvo) " · denunciada" else "")
                Text(m.texto ?: "(mensagem apagada)", color = c.textPrimary)
            }
        }
        Meta("O recorte é apagado em ${quando(r.retidoAte)}.")
    }
}

@Composable
private fun OpcaoRadio(rotulo: String, marcada: Boolean, aoMarcar: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).selectable(selected = marcada, role = Role.RadioButton, onClick = aoMarcar),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = marcada, onClick = null)
        Text(rotulo, Modifier.padding(start = EstagramSpacing.s2.dp), color = LocalCores.current.textPrimary)
    }
}

// --- Convites ---

@Composable
private fun SecaoConvites(fonte: FonteAdmin) {
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var versao by remember { mutableIntStateOf(0) }
    var novo by remember { mutableStateOf(false) }
    var link by remember { mutableStateOf<String?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Button(onClick = { novo = true }) { Text("Novo link de convite") }
        erro?.let { Text(it, color = c.statusError) }
        Carregar(versao, { fonte.listarConvites() }) { lista, _ ->
            if (lista.isEmpty()) Text("Nenhum convite ainda.", color = c.textSecondary)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                items(lista, key = { it.id }) { cv: ConviteAdminApp ->
                    Cartao {
                        Text(cv.email ?: "Link sem e-mail", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                        Meta("${RotulosAdmin.estadoConvite(cv.estado)} · criado ${quando(cv.criadoEm)}" + (cv.usuarioReservado?.let { " · @$it reservado" } ?: ""))
                        if (cv.estado != "usado") Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                            OutlinedButton(onClick = {
                                erro = null
                                escopo.launch {
                                    try { link = montarLink(fonte.reemitirConvite(cv.id)); versao++ }
                                    catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDe(e) }
                                }
                            }) { Text("Reemitir") }
                            if (cv.estado == "aberto") OutlinedButton(onClick = {
                                erro = null
                                escopo.launch {
                                    try { fonte.revogarConvite(cv.id); versao++ }
                                    catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDe(e) }
                                }
                            }) { Text("Revogar") }
                        }
                    }
                }
            }
        }
    }
    if (novo) DialogoNovoConvite(fonte, aoCriado = { token -> link = montarLink(token); versao++ }, aoFechar = { novo = false })
    link?.let { l -> DialogoLinkConvite(l) { link = null } }
}

private fun montarLink(token: String) = "${BuildConfig.SITE_URL}/convite/$token"

@Composable
private fun DialogoNovoConvite(fonte: FonteAdmin, aoCriado: (String) -> Unit, aoFechar: () -> Unit) {
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var cargo by remember { mutableStateOf("") }
    var setor by remember { mutableStateOf("") }
    var usuario by remember { mutableStateOf("") }
    var ocupado by remember { mutableStateOf(false) }
    var erro by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!ocupado) aoFechar() },
        title = { Text("Novo link de convite") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text("Gere o link e envie à pessoa: ela informa o próprio e-mail ao se cadastrar. Vale para um único cadastro e expira em 7 dias.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                OutlinedTextField(cargo, { cargo = it.take(60) }, label = { Text("Cargo (opcional)") }, singleLine = true, enabled = !ocupado, modifier = Modifier.fillMaxWidth())
                Text("Setor (opcional)", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    ValidacaoPerfil.SETORES.forEach { s -> FilterChip(selected = setor == s, onClick = { setor = if (setor == s) "" else s }, label = { Text(s) }) }
                }
                OutlinedTextField(usuario, { usuario = it.lowercase().take(30) }, label = { Text("@usuário reservado (opcional)") }, singleLine = true, enabled = !ocupado, modifier = Modifier.fillMaxWidth())
                erro?.let { Text(it, color = c.statusError) }
            }
        },
        confirmButton = {
            Button(enabled = !ocupado, onClick = {
                when {
                    !ValidacaoAdmin.usuarioReservadoOk(usuario) -> erro = "@usuário reservado em formato inválido."
                    else -> {
                        ocupado = true; erro = null
                        escopo.launch {
                            try { aoCriado(fonte.criarConvite(null, cargo.ifBlank { null }, setor.ifBlank { null }, usuario.ifBlank { null })); aoFechar() }
                            catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDe(e); ocupado = false }
                        }
                    }
                }
            }) { Text(if (ocupado) "Gerando…" else "Gerar link") }
        },
        dismissButton = { TextButton(onClick = aoFechar, enabled = !ocupado) { Text("Cancelar") } },
    )
}

@Composable
private fun DialogoLinkConvite(link: String, aoFechar: () -> Unit) {
    val contexto = LocalContext.current
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text("Link do convite") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Text(link, color = LocalCores.current.textPrimary)
                Text("O link só aparece agora (no banco fica só o hash). Envie ao convidado por um canal de confiança; vale 7 dias e só uma vez.", color = LocalCores.current.textSecondary)
            }
        },
        confirmButton = {
            Button(onClick = {
                val envio = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link)
                contexto.startActivity(Intent.createChooser(envio, "Enviar convite"))
            }) { Text("Compartilhar") }
        },
        dismissButton = { TextButton(onClick = aoFechar) { Text("Fechar") } },
    )
}

// --- Tickets ---

@Composable
private fun SecaoTickets(fonte: FonteAdmin) {
    val c = LocalCores.current
    var filtro by rememberSaveable { mutableStateOf("") }
    var versao by remember { mutableIntStateOf(0) }
    var editar by remember { mutableStateOf<TicketAdminApp?>(null) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            (listOf("" to "Todos") + RotulosAdmin.STATUS_TICKET).forEach { (v, r) -> FilterChip(selected = filtro == v, onClick = { filtro = v }, label = { Text(r) }) }
        }
        Carregar(filtro to versao, { fonte.listarTickets(filtro.ifEmpty { null }) }) { lista, _ ->
            if (lista.isEmpty()) Text("Nenhum ticket aqui.", color = c.textSecondary)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                items(lista, key = { it.id }) { t ->
                    Cartao {
                        Text(t.titulo, fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                        Meta("${RotulosAdmin.TIPO_TICKET[t.tipo] ?: "Aviso"} · ${RotulosAdmin.STATUS_TICKET.firstOrNull { it.first == t.status }?.second ?: "—"} · ${quando(t.criadoEm)} · @${t.autorUsuario}")
                        Text(t.descricao, color = c.textPrimary)
                        t.notaAdmin?.let { Meta("Sua resposta: $it") }
                        OutlinedButton(onClick = { editar = t }) { Text("Atualizar") }
                    }
                }
            }
            editar?.let { t ->
                var status by remember { mutableStateOf(t.status) }
                var nota by remember { mutableStateOf(t.notaAdmin.orEmpty()) }
                val escopo = rememberCoroutineScope()
                var ocupado by remember { mutableStateOf(false) }
                var erro by remember { mutableStateOf<String?>(null) }
                AlertDialog(
                    onDismissRequest = { if (!ocupado) editar = null },
                    title = { Text("Atualizar ticket") },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                            Column(Modifier.selectableGroup()) { RotulosAdmin.STATUS_TICKET.forEach { (v, r) -> OpcaoRadio(r, status == v) { status = v } } }
                            OutlinedTextField(nota, { nota = it.take(500) }, label = { Text("Resposta ao autor (opcional)") }, minLines = 2, enabled = !ocupado, modifier = Modifier.fillMaxWidth())
                            erro?.let { Text(it, color = c.statusError) }
                        }
                    },
                    confirmButton = {
                        Button(enabled = !ocupado, onClick = {
                            ocupado = true; erro = null
                            escopo.launch {
                                try { fonte.atualizarTicket(t.id, status, nota); editar = null; versao++ }
                                catch (e: CancellationException) { throw e } catch (e: Exception) { erro = mensagemDe(e); ocupado = false }
                            }
                        }) { Text(if (ocupado) "Salvando…" else "Salvar") }
                    },
                    dismissButton = { TextButton(onClick = { editar = null }, enabled = !ocupado) { Text("Cancelar") } },
                )
            }
        }
    }
}

// --- Auditoria ---

@Composable
private fun SecaoAuditoria(fonte: FonteAdmin) {
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var extras by remember { mutableStateOf<List<RegistroAuditoriaApp>>(emptyList()) }
    var carregandoMais by remember { mutableStateOf(false) }
    var fim by remember { mutableStateOf(false) }
    Carregar(Unit, { fonte.auditoria() }) { primeiros, _ ->
        val todos = primeiros + extras
        LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            items(todos, key = { it.id }) { r ->
                Cartao {
                    Text(RotulosAdmin.acaoAuditoria(r.acao), fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                    Meta("${quando(r.criadoEm)} · por ${r.atorUsuario?.let { "@$it" } ?: "—"}" + (r.alvoTipo?.let { " · alvo: ${it.filter { ch -> ch.isLetter() || ch == '_' }.take(30)}" } ?: ""))
                    r.motivo?.let { Meta("Motivo: $it") }
                }
            }
            if (todos.size >= 50 && !fim) item {
                OutlinedButton(enabled = !carregandoMais, onClick = {
                    val ultimo = todos.lastOrNull()?.id ?: return@OutlinedButton
                    carregandoMais = true
                    escopo.launch {
                        try { val mais = fonte.auditoria(ultimo); extras = extras + mais; if (mais.size < 50) fim = true }
                        catch (e: CancellationException) { throw e } catch (_: Exception) { fim = true }
                        finally { carregandoMais = false }
                    }
                }) { Text(if (carregandoMais) "Carregando…" else "Ver mais") }
            }
        }
    }
}

// --- Manutenção ---

@Composable
private fun SecaoManutencao(fonte: FonteAdmin) {
    val c = LocalCores.current
    var versao by remember { mutableIntStateOf(0) }
    var abrir by remember { mutableStateOf(false) }
    Carregar(versao, { fonte.estadoManutencao() }) { m, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            Cartao {
                Text(if (m.ativa) "Manutenção LIGADA" else "Manutenção desligada", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                Meta(
                    if (m.ativa) "O site e o app mostram a tela de atualização para todos (em até 10 segundos)."
                    else "O site e o app estão funcionando normalmente.",
                )
                m.alteradoPorUsuario?.let { Meta("Última mudança por @$it${m.alteradoEm?.let { e -> " · ${quando(e)}" } ?: ""}") }
            }
            Button(onClick = { abrir = true }) { Text(if (m.ativa) "Desligar manutenção" else "Ligar manutenção") }
        }
        if (abrir) DialogoMotivo(
            titulo = if (m.ativa) "Desligar manutenção" else "Ligar manutenção",
            texto = if (m.ativa) "O site e o app voltam ao normal." else "Tira o site e o app do ar para todo mundo até você desligar.",
            rotulo = if (m.ativa) "Desligar" else "Ligar",
            confirmacao = if (m.ativa) null else "Entendi: todos verão a tela de manutenção.",
            aoConfirmar = { motivo -> fonte.definirManutencao(!m.ativa, motivo); versao++ },
            aoFechar = { abrir = false },
        )
    }
}

// --- Organizadores (quem pode criar eventos e quem pode publicar a Agenda; só administrador com 2FA, conferido pelo banco e registrado na auditoria) ---

@Composable
private fun SecaoOrganizadores() {
    val fonte = LocalEventos.current ?: return
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var versao by remember { mutableIntStateOf(0) }
    var usuario by rememberSaveable { mutableStateOf("") }
    var comEventos by rememberSaveable { mutableStateOf(true) }
    var comAgenda by rememberSaveable { mutableStateOf(false) }
    var erro by remember { mutableStateOf<String?>(null) }
    var ocupado by remember { mutableStateOf(false) }
    var revogar by remember { mutableStateOf<Pair<PessoaComPermissoes, Permissao>?>(null) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Text(
            "Todo membro ativo já cria eventos (1 por dia e até 2 em andamento). Aqui você libera \"Mais eventos\" (até 10 por dia) e/ou a publicação da Agenda diária. Administradores já podem as duas coisas.",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        OutlinedTextField(
            value = usuario, onValueChange = { usuario = it.trim().removePrefix("@").lowercase().take(30) }, enabled = !ocupado, singleLine = true,
            label = { Text("@usuário do membro") }, modifier = Modifier.fillMaxWidth(),
        )
        Column(Modifier.selectableGroup()) {
            LinhaPermissao("Mais eventos (até 10 por dia)", comEventos, !ocupado) { comEventos = it }
            LinhaPermissao("Publicar a Agenda diária", comAgenda, !ocupado) { comAgenda = it }
        }
        Button(
            enabled = !ocupado && usuario.isNotEmpty() && ValidacaoAdmin.usuarioReservadoOk(usuario) && (comEventos || comAgenda),
            onClick = {
                ocupado = true; erro = null
                val u = usuario
                val pedidas = listOfNotNull(Permissao.EVENTOS.takeIf { comEventos }, Permissao.AGENDA.takeIf { comAgenda })
                escopo.launch {
                    var concedeu = 0
                    var falhou: String? = null
                    for (p in pedidas) {
                        try {
                            if (p == Permissao.EVENTOS) fonte.concederOrganizador(u) else fonte.concederEditorAgenda(u)
                            concedeu++
                        }
                        catch (e: CancellationException) { throw e }
                        catch (e: IllegalArgumentException) { falhou = "Digite um @usuário válido."; break }
                        catch (e: Exception) { falhou = if (e is ErroApi) Mensagens.deEvento(e) else Mensagens.GENERICO; break }
                    }
                    if (falhou == null) usuario = ""
                    erro = falhou?.let { if (concedeu > 0) "$it Uma das permissões foi concedida; confira a lista." else it }
                    if (concedeu > 0) versao++
                    ocupado = false
                }
            },
            modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text("Conceder") }
        erro?.let { Text(it, color = c.statusError) }
        Carregar(versao, { LogicaPermissoes.juntar(fonte.listarOrganizadores(), fonte.listarEditoresAgenda()) }) { lista, _ ->
            if (lista.isEmpty()) Text("Ninguém além dos administradores.", color = c.textSecondary)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                items(lista, key = { it.perfilId }) { pessoa ->
                    Cartao {
                        Text(pessoa.nome, fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                        Meta("@${pessoa.usuario}")
                        for (p in Permissao.entries) {
                            if (!pessoa.desde.containsKey(p)) continue
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                                Text(
                                    p.rotulo + (pessoa.desde[p]?.let { " · desde ${quando(it)}" } ?: ""),
                                    color = c.textPrimary, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f),
                                )
                                OutlinedButton(
                                    onClick = { revogar = pessoa to p },
                                    modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Revogar ${p.rotulo} de @${pessoa.usuario}" },
                                ) { Text("Revogar") }
                            }
                        }
                    }
                }
            }
        }
    }
    revogar?.let { (pessoa, p) ->
        val efeito = if (p == Permissao.EVENTOS) "A pessoa volta ao limite comum (1 evento por dia e até 2 em andamento). Os eventos que ela criou continuam."
        else "A pessoa deixa de poder publicar a Agenda. As edições que ela publicou continuam."
        DialogoConfirmar("Revogar \"${p.rotulo}\" de @${pessoa.usuario}?", efeito, "Revogar", { revogar = null }) {
            revogar = null
            escopo.launch {
                try {
                    if (p == Permissao.EVENTOS) fonte.revogarOrganizador(pessoa.perfilId) else fonte.revogarEditorAgenda(pessoa.perfilId)
                    versao++
                }
                catch (e: CancellationException) { throw e } catch (e: Exception) { erro = if (e is ErroApi) Mensagens.deEvento(e) else Mensagens.GENERICO }
            }
        }
    }
}

@Composable
private fun LinhaPermissao(rotulo: String, marcada: Boolean, habilitada: Boolean, aoMudar: (Boolean) -> Unit) {
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
            .toggleable(value = marcada, enabled = habilitada, role = Role.Checkbox, onValueChange = aoMudar),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = marcada, onCheckedChange = null, enabled = habilitada)
        Text(rotulo, color = c.textPrimary, modifier = Modifier.padding(start = EstagramSpacing.s2.dp))
    }
}
