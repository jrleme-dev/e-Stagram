package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramFestivos
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.festivos.CalendarioFestivo
import br.com.jrlemedev.estagram.festivos.Excecoes
import br.com.jrlemedev.estagram.festivos.FonteFestivos
import br.com.jrlemedev.estagram.festivos.deFestivo
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

val LocalFestivos = compositionLocalOf<FonteFestivos?> { null }

private val BR = DateTimeFormatter.ofPattern("dd/MM/yyyy")

/** Administração > Temas (mesma função da web): desligar uma data padrão neste ano e criar datas extras. O banco confere 2FA, limites e audita. */
@Composable
fun SecaoTemas() {
    val fonte = LocalFestivos.current ?: return
    val controle = LocalControleFestivo.current
    val c = LocalCores.current
    val escopo = rememberCoroutineScope()
    var versao by remember { mutableIntStateOf(0) }
    var excecoes by remember { mutableStateOf<Excecoes?>(null) }
    var falhaLeitura by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var ocupado by remember { mutableStateOf(false) }
    var nome by rememberSaveable { mutableStateOf("") }
    var saudacao by rememberSaveable { mutableStateOf("") }
    var paleta by rememberSaveable { mutableStateOf(EstagramFestivos.datas.first().id) }
    val hoje = remember { CalendarioFestivo.hojeBrasilia() }
    var inicio by rememberSaveable { mutableStateOf(hoje.toString()) }
    var fim by rememberSaveable { mutableStateOf(hoje.toString()) }

    // A prévia local some ao sair desta aba.
    DisposableEffect(Unit) { onDispose { controle?.verPrevia(null) } }
    LaunchedEffect(versao) {
        try { excecoes = CalendarioFestivo.lerExcecoes(fonte.excecoesFestivas()); falhaLeitura = false }
        catch (e: CancellationException) { throw e } catch (_: Exception) { falhaLeitura = true }
    }

    fun executar(sucesso: String, aoOk: () -> Unit = {}, acao: suspend () -> Unit) {
        ocupado = true; msg = null
        escopo.launch {
            // Depois de gravar, o próprio app relê as exceções na hora: o tema muda agora, sem esperar a releitura de 6 horas.
            try { acao(); msg = true to sucesso; aoOk(); versao++; controle?.atualizar(fonte) }
            catch (e: CancellationException) { throw e }
            catch (e: IllegalArgumentException) { msg = false to "Dados inválidos." }
            catch (e: Exception) { msg = false to (if (e is ErroApi) Mensagens.deFestivo(e) else Mensagens.GENERICO) }
            ocupado = false
        }
    }

    @Composable
    fun BotaoPrevia(id: String) {
        val ativa = controle?.previaAtiva == id
        OutlinedButton(
            onClick = { controle?.verPrevia(if (ativa) null else id) },
            modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
        ) { Text(if (ativa) "Sair da prévia" else "Ver agora") }
    }

    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp)) {
        Text(
            "Datas festivas mudam as cores e mostram uma saudação no início. Desligue uma data neste ano ou crie datas extras (só com as paletas aprovadas). " +
                "A mudança chega ao app ao abri-lo ou em até 6 horas. Toda ação vai para a auditoria.",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        if (falhaLeitura) Text("Não foi possível ler as exceções agora. Mostrando só o calendário padrão.", color = c.statusError)
        msg?.let { (ok, t) -> Text(t, color = if (ok) c.textPrimary else c.statusError) }

        Text("Datas padrão", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        Text(
            "Cada data só aparece no período indicado; “Religar” apenas devolve a data ao calendário, não a coloca no ar fora do período. " +
                "Para usar um tema hoje, toque em “Aplicar hoje”.",
            color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
        )
        val ex = excecoes ?: Excecoes.NENHUMA
        EstagramFestivos.datas.map { d ->
            // A janela que ainda não passou: a do ano corrente, ou a do seguinte se já terminou.
            var ano = hoje.year
            if (CalendarioFestivo.janela(d, ano).second < hoje) ano++
            val (ini, fimJ) = CalendarioFestivo.janela(d, ano)
            Triple(d, ano, ini to fimJ)
        }.sortedBy { it.third.first }.forEach { (d, ano, janela) ->
            val desligada = CalendarioFestivo.chaveDesligada(d.id, ano) in ex.desligadas
            Column(
                Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp),
            ) {
                Text("${d.emoji} ${d.nome}", fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                Text("${janela.first.format(BR)} a ${janela.second.format(BR)}${if (desligada) " · desligada" else ""}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    BotaoPrevia(d.id)
                    OutlinedButton(
                        enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                        onClick = { executar("${d.nome} aplicado hoje para todos. Termina ao fim do dia.") { fonte.criarFestaExtra("${d.nome} (hoje)", null, d.id, hoje, hoje) } },
                    ) { Text("Aplicar hoje") }
                    OutlinedButton(
                        enabled = !ocupado, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                        onClick = { executar(if (desligada) "Data religada." else "Data desligada neste ano.") { fonte.desligarFesta(d.id, ano, !desligada) } },
                    ) { Text(if (desligada) "Religar" else "Desligar") }
                }
            }
        }

        Text("Nova data extra", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        OutlinedTextField(nome, { nome = it.replace("\n", " ").take(40) }, label = { Text("Nome (até 40)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(saudacao, { saudacao = it.replace("\n", " ").take(60) }, label = { Text("Saudação (opcional, até 60; vazia = só as cores)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            EstagramFestivos.datas.forEach { d -> FilterChip(selected = paleta == d.id, onClick = { paleta = d.id }, label = { Text(d.nome) }) }
        }
        OutlinedTextField(inicio, { inicio = it.take(10) }, label = { Text("Início (AAAA-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(fim, { fim = it.take(10) }, label = { Text("Fim (AAAA-MM-DD, até 14 dias)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        val ini = runCatching { LocalDate.parse(inicio) }.getOrNull()
        val fi = runCatching { LocalDate.parse(fim) }.getOrNull()
        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
            Button(
                enabled = !ocupado && nome.isNotBlank() && ini != null && fi != null && !ini.isBefore(hoje) && !fi.isBefore(ini),
                modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp),
                onClick = {
                    val i = ini ?: return@Button; val f = fi ?: return@Button
                    executar("Data extra criada.", { nome = ""; saudacao = "" }) { fonte.criarFestaExtra(nome.trim(), saudacao.trim().ifEmpty { null }, paleta, i, f) }
                },
            ) { Text("Criar data extra") }
            BotaoPrevia(paleta)
        }

        Text("Datas extras", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
        val vigentes = ex.extras.filter { !it.fim.isBefore(hoje) }
        if (vigentes.isEmpty()) Text("Nenhuma data extra vigente ou futura.", color = c.textSecondary)
        vigentes.forEach { e ->
            Column(
                Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(EstagramSpacing.s3.dp),
                verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp),
            ) {
                Text(e.nome, fontWeight = FontWeight.SemiBold, color = c.textPrimary)
                Text(
                    "${e.inicio.format(BR)} a ${e.fim.format(BR)} · ${CalendarioFestivo.dataPorId(e.paleta)?.nome ?: e.paleta}" + (e.saudacao?.let { " · “$it”" } ?: " · sem faixa"),
                    style = MaterialTheme.typography.bodySmall, color = c.textSecondary,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp)) {
                    BotaoPrevia(e.paleta)
                    OutlinedButton(
                        enabled = !ocupado,
                        modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Remover a data extra ${e.nome}" },
                        onClick = { executar("Data extra removida.") { fonte.removerFestaExtra(e.id) } },
                    ) { Text("Remover") }
                }
            }
        }
    }
}
