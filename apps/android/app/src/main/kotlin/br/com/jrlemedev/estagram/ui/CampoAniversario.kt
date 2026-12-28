package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.aniversarios.DataAniversario
import br.com.jrlemedev.estagram.aniversarios.FonteAniversarios
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal fun mensagemDeAniversario(e: Exception): String = if (e is ErroApi) Mensagens.dePost(e) else Mensagens.GENERICO

/**
 * Campo "Data de aniversário" (ticket 69): dia e mês (sem ano), opcional. Usado no popup do boletim e em Preferências.
 * Carrega a data atual por conta própria; salvar e apagar passam pelo banco, que confere formato e o teto de 3 mudanças em 30 dias.
 * Sem fonte (recurso desligado) o campo não aparece.
 */
@Composable
fun CampoAniversario(fonte: FonteAniversarios?, perfilId: String, modifier: Modifier = Modifier) {
    if (fonte == null) return
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var carregado by remember(perfilId) { mutableStateOf(false) }
    var salva by remember(perfilId) { mutableStateOf<DataAniversario?>(null) }
    var mes by remember(perfilId) { mutableStateOf<Int?>(null) }
    var dia by remember(perfilId) { mutableStateOf<Int?>(null) }
    var ocupado by remember(perfilId) { mutableStateOf(false) }
    var aviso by remember(perfilId) { mutableStateOf<String?>(null) }
    var erro by remember(perfilId) { mutableStateOf(false) }
    var confirmaApagar by remember(perfilId) { mutableStateOf(false) }

    LaunchedEffect(perfilId) {
        try { fonte.aniversarioDoPerfil(perfilId) } catch (e: CancellationException) { throw e } catch (_: Exception) { null }
            ?.let { salva = it; mes = it.mes; dia = it.dia }
        carregado = true
    }
    // Trocar o mês pode deixar o dia impossível (30/02): o dia é descartado em vez de salvar errado.
    fun escolherMes(m: Int) {
        mes = m; aviso = null; erro = false
        if (dia != null && dia!! > LogicaAniversarios.diasDoMes(m)) { dia = null; erro = true; aviso = LogicaAniversarios.AVISO_DIA_INVALIDO }
    }
    val data = LogicaAniversarios.lerData(mes, dia)
    val mudou = data != null && data != salva

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
            Seletor("Dia", dia?.toString() ?: "Dia", (1..(mes?.let { LogicaAniversarios.diasDoMes(it) } ?: 31)).map { it.toString() }, !ocupado && carregado, Modifier.weight(1f)) { dia = it.toInt(); aviso = null }
            Seletor("Mês", mes?.let { LogicaAniversarios.MESES[it - 1].replaceFirstChar { ch -> ch.uppercase() } } ?: "Mês", LogicaAniversarios.MESES.map { it.replaceFirstChar { ch -> ch.uppercase() } }, !ocupado && carregado, Modifier.weight(2f)) { nome ->
                escolherMes(LogicaAniversarios.MESES.indexOfFirst { it.equals(nome, ignoreCase = true) } + 1)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Icon(Icones.Cadeado, null, tint = c.textSecondary, modifier = Modifier.size(16.dp))
            Text(LogicaAniversarios.NOTA_PRIVACIDADE, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            BotaoCarregando("Salvar data", "Salvando…", ocupado, enabled = mudou && carregado) {
                val d = data ?: return@BotaoCarregando
                ocupado = true
                escopo.launch {
                    try {
                        fonte.salvarAniversario(d.mes, d.dia); salva = d; erro = false
                        aviso = "Data salva: ${LogicaAniversarios.rotulo(d)}."
                    } catch (e: CancellationException) { throw e } catch (e: Exception) { erro = true; aviso = mensagemDeAniversario(e) }
                    ocupado = false
                }
            }
            if (salva != null) OutlinedButton(
                onClick = { confirmaApagar = true }, enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = c.statusError),
            ) { Text("Apagar data") }
        }
        Text(aviso ?: LogicaAniversarios.LIMITE_TEXTO, style = MaterialTheme.typography.bodySmall, color = if (erro && aviso != null) c.statusError else c.textSecondary)
    }
    if (confirmaApagar) {
        AlertDialog(
            onDismissRequest = { confirmaApagar = false },
            title = { Text("Apagar data?") },
            text = { Text("Sua data de aniversário deixa de aparecer para os seguidores mútuos. Apagar não conta no limite de alterações.") },
            dismissButton = { TextButton(onClick = { confirmaApagar = false }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Cancelar") } },
            confirmButton = {
                androidx.compose.material3.Button(
                    onClick = {
                        confirmaApagar = false; ocupado = true
                        escopo.launch {
                            try { fonte.removerAniversario(); salva = null; mes = null; dia = null; erro = false; aviso = "Data apagada." }
                            catch (e: CancellationException) { throw e } catch (e: Exception) { erro = true; aviso = mensagemDeAniversario(e) }
                            ocupado = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.statusError, contentColor = c.actionOnPrimary), modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                ) { Text("Apagar data") }
            },
        )
    }
}

/** Campo somente leitura que abre um menu (mesmo padrão do seletor de setor). */
@Composable
private fun Seletor(rotulo: String, valor: String, opcoes: List<String>, habilitado: Boolean, modifier: Modifier, aoEscolher: (String) -> Unit) {
    var aberto by remember { mutableStateOf(false) }
    Box(modifier) {
        OutlinedTextField(
            value = valor, onValueChange = {}, readOnly = true, enabled = habilitado, singleLine = true, label = { Text(rotulo) },
            trailingIcon = { androidx.compose.material3.Icon(Icones.Voltar, null, Modifier.size(18.dp).rotate(-90f)) }, modifier = Modifier.fillMaxWidth(),
        )
        Box(
            Modifier.matchParentSize().clickable(enabled = habilitado, role = Role.DropdownList, onClickLabel = "Escolher: $rotulo") { aberto = true }
                .semantics { contentDescription = "$rotulo: $valor" },
        )
        DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }) {
            opcoes.forEach { o -> DropdownMenuItem(text = { Text(o) }, onClick = { aoEscolher(o); aberto = false }) }
        }
    }
}
