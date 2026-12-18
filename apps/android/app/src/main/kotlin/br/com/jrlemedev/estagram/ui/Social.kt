package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteSocial
import br.com.jrlemedev.estagram.rede.MeuTicket
import br.com.jrlemedev.estagram.rede.PessoaReacao
import br.com.jrlemedev.estagram.rede.Reacao
import br.com.jrlemedev.estagram.rede.TipoTicket
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant

/** Fonte de sugestões, quem reagiu e presença; fornecida pela tela principal (nula na prévia e nos testes). */
val LocalSocial = compositionLocalOf<FonteSocial?> { null }

/** Carregador de imagens (fotos de perfil nos avatares); nulo na prévia e nos testes. */
val LocalImagens = compositionLocalOf<br.com.jrlemedev.estagram.rede.CarregadorImagens?> { null }

/** Presença online dos perfis que estão na tela; nula fora da área de membros (a bolinha não aparece). */
val LocalPresenca = compositionLocalOf<PresencaApp?> { null }

/**
 * Quem está online agora. As telas registram os ids que mostram (DisposableEffect); a tela principal consulta em lote
 * (até 100 ids por vez) a cada 45 s e logo após uma tela nova registrar ids. Falha de rede deixa tudo como está.
 */
@Stable
class PresencaApp(private val fonte: FonteSocial) {
    var online by mutableStateOf<Set<String>>(emptySet())
        private set
    var registros by mutableIntStateOf(0)
        private set
    private val contagem = HashMap<String, Int>()

    fun registrar(id: String) { contagem[id] = (contagem[id] ?: 0) + 1; registros++ }

    fun liberar(id: String) {
        val n = (contagem[id] ?: 1) - 1
        if (n <= 0) contagem.remove(id) else contagem[id] = n
    }

    suspend fun batimento() {
        try { fonte.registrarPresenca() } catch (e: CancellationException) { throw e } catch (_: Exception) { }
    }

    suspend fun atualizar() {
        val ids = contagem.keys.toList()
        if (ids.isEmpty()) return
        try {
            val novos = HashSet<String>()
            ids.chunked(100).forEach { novos += fonte.presencasOnline(it) }
            online = novos
        } catch (e: CancellationException) { throw e } catch (_: Exception) { }
    }
}

/** Bolinha no canto do avatar: verde cheia = online; vazada com contorno = offline (a forma também muda, não só a cor). */
@Composable
fun BoxScopeBolinha(perfilId: String, modifier: Modifier = Modifier) {
    val presenca = LocalPresenca.current ?: return
    val c = LocalCores.current
    DisposableEffect(perfilId) {
        presenca.registrar(perfilId)
        onDispose { presenca.liberar(perfilId) }
    }
    val online = perfilId.lowercase() in presenca.online
    val forma = if (online) {
        Modifier.size(12.dp).background(c.statusSuccess, CircleShape).border(2.dp, c.bgCanvas, CircleShape)
    } else {
        Modifier.size(12.dp).background(c.bgCanvas, CircleShape).border(2.dp, c.textSecondary, CircleShape)
    }
    Box(modifier.then(forma).semantics { contentDescription = if (online) "online" else "offline" })
}

// --- Quem reagiu ---

private sealed interface EstadoQuem {
    data object Carregando : EstadoQuem
    data object Erro : EstadoQuem
    data class Pronto(val pessoas: List<PessoaReacao>) : EstadoQuem
}

/** Lista de quem reagiu a um post ou comentário; carrega a cada abertura. Nomes sempre como texto puro. */
@Composable
fun DialogoQuemReagiu(tipo: String, id: String, aoFechar: () -> Unit) {
    val fonte = LocalSocial.current ?: run { aoFechar(); return }
    val c = LocalCores.current
    var estado by remember { mutableStateOf<EstadoQuem>(EstadoQuem.Carregando) }
    LaunchedEffect(tipo, id) {
        estado = try { EstadoQuem.Pronto(fonte.quemReagiu(tipo, id)) } catch (e: CancellationException) { throw e } catch (_: Exception) { EstadoQuem.Erro }
    }
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text("Quem reagiu", modifier = Modifier.semantics { heading() }) },
        text = {
            when (val e = estado) {
                EstadoQuem.Carregando -> Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(EstagramSpacing.s3.dp)); Text("Carregando…")
                }
                EstadoQuem.Erro -> Text("Não foi possível carregar agora. Tente de novo.", color = c.statusError)
                is EstadoQuem.Pronto -> if (e.pessoas.isEmpty()) Text("Ninguém reagiu ainda.") else LazyColumn(Modifier.heightIn(max = 360.dp)) {
                    items(e.pessoas, key = { it.perfilId }) { p ->
                        Row(Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).padding(vertical = EstagramSpacing.s1.dp), verticalAlignment = Alignment.CenterVertically) {
                            AvatarIniciais(p.nome, 36.dp, p.perfilId)
                            Spacer(Modifier.width(EstagramSpacing.s3.dp))
                            Column(Modifier.weight(1f)) {
                                Text("@${p.usuario}", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1)
                                Text(p.nome + if (p.eu) " (você)" else "", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1)
                            }
                            val r = Reacao.de(p.reacao)
                            Text(r?.emoji.orEmpty(), style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { contentDescription = r?.rotulo ?: "reação" })
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = aoFechar) { Text("Fechar") } },
    )
}

// --- Sugestões e problemas ---

private fun fraseErroAviso(e: Exception) = when ((e as? ErroApi)?.codigo) {
    "limite_tickets" -> "Você já enviou bastante por agora. Tente de novo mais tarde."
    "texto_invalido" -> "Confira o título e a descrição (tamanho e caracteres)."
    else -> when ((e as? ErroApi)?.tipo) {
        ErroApi.Tipo.SEM_REDE -> "Sem conexão. Tente de novo quando voltar."
        ErroApi.Tipo.LIMITE -> "Muitas ações seguidas. Aguarde um minuto."
        else -> "Não foi possível enviar agora. Tente de novo."
    }
}

/** Botão pequeno e fixo no canto da tela principal; abre o formulário. */
@Composable
fun BotaoFlutuanteAviso(modifier: Modifier = Modifier, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Box(
        modifier.size(EstagramBrand.targetDp.dp).clip(CircleShape).background(c.bgRaised, CircleShape).border(1.dp, c.borderControl, CircleShape)
            .clickable(role = Role.Button, onClickLabel = "Enviar sugestão ou avisar de um problema", onClick = aoClicar),
        contentAlignment = Alignment.Center,
    ) { androidx.compose.material3.Icon(Icones.Info, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
}

/** Botão flutuante das conversas (fica acima do botão de sugestão), com ponto quando há mensagens não lidas. */
@Composable
fun BotaoFlutuanteConversas(naoLidas: Int, modifier: Modifier = Modifier, aoClicar: () -> Unit) {
    val c = LocalCores.current
    Box(modifier.size(EstagramBrand.targetDp.dp)) {
        Box(
            Modifier.matchParentSize().clip(CircleShape).background(c.bgRaised, CircleShape).border(1.dp, c.borderControl, CircleShape)
                .clickable(role = Role.Button, onClickLabel = if (naoLidas > 0) "Abrir conversas, $naoLidas não lidas" else "Abrir conversas", onClick = aoClicar),
            contentAlignment = Alignment.Center,
        ) { androidx.compose.material3.Icon(Icones.Chat, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
        if (naoLidas > 0) Box(Modifier.align(Alignment.TopEnd).size(12.dp).background(c.actionPrimary, CircleShape))
    }
}

@Composable
fun DialogoAviso(pagina: String?, aoFechar: () -> Unit, aoEnviado: () -> Unit) {
    val fonte = LocalSocial.current ?: run { aoFechar(); return }
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var tipo by rememberSaveable { mutableStateOf(TipoTicket.SUGESTAO) }
    var titulo by rememberSaveable { mutableStateOf("") }
    var descricao by rememberSaveable { mutableStateOf("") }
    var erro by remember { mutableStateOf<String?>(null) }
    var enviando by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = { if (!enviando) aoFechar() },
        title = { Text("Sugestão ou problema", modifier = Modifier.semantics { heading() }) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                Row(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                    TipoTicket.entries.forEach { t ->
                        Row(
                            Modifier.heightIn(min = EstagramBrand.targetDp.dp).toggleable(value = tipo == t, role = Role.RadioButton, enabled = !enviando) { tipo = t },
                            verticalAlignment = Alignment.CenterVertically,
                        ) { RadioButton(selected = tipo == t, onClick = null); Spacer(Modifier.width(EstagramSpacing.s2.dp)); Text(t.rotulo) }
                    }
                }
                OutlinedTextField(titulo, { titulo = it.take(ValidacaoAviso.TITULO_MAX) }, Modifier.fillMaxWidth(), label = { Text("Título") }, singleLine = true, enabled = !enviando)
                OutlinedTextField(
                    descricao, { descricao = it.take(ValidacaoAviso.DESCRICAO_MAX) }, Modifier.fillMaxWidth(),
                    label = { Text(if (tipo == TipoTicket.BUG) "O que aconteceu? Em que tela?" else "Conte a sua ideia") },
                    minLines = 3, maxLines = 6, enabled = !enviando,
                )
                Text("Não escreva senhas nem dados pessoais.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                erro?.let { Text(it, color = c.statusError, style = MaterialTheme.typography.bodySmall, modifier = Modifier.semantics { contentDescription = "Erro: $it" }) }
            }
        },
        confirmButton = {
            Button(enabled = !enviando, onClick = {
                val problema = ValidacaoAviso.erro(titulo, descricao)
                if (problema != null) { erro = problema; return@Button }
                enviando = true; erro = null
                escopo.launch {
                    try {
                        fonte.abrirTicket(tipo, ValidacaoAviso.titulo(titulo), descricao.trim(), pagina)
                        aoEnviado()
                    } catch (e: CancellationException) { throw e } catch (e: Exception) { erro = fraseErroAviso(e); enviando = false }
                }
            }) { Text(if (enviando) "Enviando…" else "Enviar") }
        },
        dismissButton = { TextButton(onClick = aoFechar, enabled = !enviando) { Text("Cancelar") } },
    )
}

/** "Meus avisos": o que a pessoa enviou, a situação e a resposta da administração. */
@Composable
fun TelaMeusAvisos(aoVoltar: () -> Unit) {
    val fonte = LocalSocial.current
    val c = LocalCores.current
    var itens by remember { mutableStateOf<List<MeuTicket>?>(null) }
    var falhou by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        try { itens = fonte?.meusTickets() } catch (e: CancellationException) { throw e } catch (_: Exception) { falhou = true }
    }
    Column(Modifier.fillMaxSize().padding(EstagramSpacing.s4.dp), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = aoVoltar, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Voltar") }
            Text("Meus avisos", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        when {
            falhou -> Text("Não foi possível carregar seus avisos agora.", color = c.statusError)
            itens == null -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
            itens!!.isEmpty() -> Text("Você ainda não enviou nada.", color = c.textSecondary)
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
                items(itens!!, key = { it.id }) { t ->
                    Column(
                        Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
                        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp),
                    ) {
                        Text(t.titulo, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        val quando = runCatching { Tempo.relativo(t.criadoEm, Instant.now()) }.getOrDefault("")
                        Text(
                            "${TipoTicket.de(t.tipo)?.rotulo ?: "Aviso"} · ${ValidacaoAviso.rotuloStatus(t.status)}" + if (quando.isNotEmpty()) " · $quando" else "",
                            style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                        )
                        t.notaAdmin?.let { Text(it, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium) }
                    }
                }
            }
        }
    }
}

// --- Configuração de presença (em Configurações) ---

@Composable
fun ConfigPresenca() {
    val fonte = LocalSocial.current ?: return
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var mostrar by remember { mutableStateOf<Boolean?>(null) }
    var erro by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { try { mostrar = fonte.minhaConfigPresenca() } catch (e: CancellationException) { throw e } catch (_: Exception) { erro = true } }
    Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
                .toggleable(value = mostrar == true, role = Role.Switch, enabled = mostrar != null) { novo ->
                    val antes = mostrar
                    mostrar = novo; erro = false
                    escopo.launch {
                        try { fonte.definirMostrarPresenca(novo) } catch (e: CancellationException) { throw e } catch (_: Exception) { mostrar = antes; erro = true }
                    }
                },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Mostrar quando estou online", Modifier.weight(1f), color = c.textPrimary)
            Switch(checked = mostrar == true, onCheckedChange = null, enabled = mostrar != null)
        }
        Text(
            "Desligado, você aparece sempre como offline para os outros (e continua vendo o status deles).",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        if (erro) Text("Não foi possível salvar agora. Tente de novo.", color = c.statusError, style = MaterialTheme.typography.bodySmall)
    }
}
