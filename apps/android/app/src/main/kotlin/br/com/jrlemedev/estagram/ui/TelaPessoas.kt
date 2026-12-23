package br.com.jrlemedev.estagram.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.pessoas.ListaPessoasViewModel
import br.com.jrlemedev.estagram.rede.PessoaApp

/** Diretório de pessoas com busca por nome ou @usuario. */
@Composable
fun TelaPessoas(modelo: ListaPessoasViewModel, aoAbrirPerfil: (String) -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    Column(Modifier.fillMaxSize()) {
        Text(
            "Pessoas", style = MaterialTheme.typography.titleMedium, color = c.textPrimary,
            modifier = Modifier.padding(horizontal = EstagramSpacing.s3.dp).semantics { heading() },
        )
        OutlinedTextField(
            value = s.consulta, onValueChange = modelo::mudarConsulta, singleLine = true,
            colors = coresCampo(), modifier = Modifier.fillMaxWidth().padding(EstagramSpacing.s3.dp).fileteFestivo(inset = 12.dp, naBase = true), label = { Text("Buscar por nome ou @usuario") },
        )
        ConteudoLista(modelo, vazio = if (s.consulta.isBlank()) "Ainda não há outras pessoas por aqui." else "Ninguém encontrado.", aoAbrirPerfil = aoAbrirPerfil)
    }
}

/** Lista de seguidores ou de quem a pessoa segue. */
@Composable
fun TelaListaSeguidores(titulo: String, modelo: ListaPessoasViewModel, aoAbrirPerfil: (String) -> Unit, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    Column(Modifier.fillMaxSize().background(c.bgCanvas)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        ConteudoLista(modelo, vazio = "Nenhuma pessoa por aqui ainda.", aoAbrirPerfil = aoAbrirPerfil)
    }
}

@Composable
private fun ConteudoLista(modelo: ListaPessoasViewModel, vazio: String, aoAbrirPerfil: (String) -> Unit) {
    val c = LocalCores.current
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = EstagramSpacing.s3.dp, vertical = EstagramSpacing.s2.dp),
            verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp),
        ) {
            items(s.pessoas, key = { it.id }) { p -> ItemPessoa(p, { aoAbrirPerfil(p.usuario) }, { modelo.alternarSeguir(p.id) }) }
            item {
                when {
                    s.carregando -> Box(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    s.erro != null -> Column(Modifier.fillMaxWidth().padding(EstagramSpacing.s4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(s.erro!!, color = c.textSecondary)
                        Button(onClick = modelo::recarregar) { Text("Tentar de novo") }
                    }
                    s.proximo != null -> TextButton(onClick = modelo::carregarMais, modifier = Modifier.fillMaxWidth()) { Text("Ver mais") }
                    s.pessoas.isEmpty() && s.carregouUmaVez -> Text(vazio, color = c.textSecondary, modifier = Modifier.padding(EstagramSpacing.s4.dp))
                }
            }
        }
        SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun ItemPessoa(p: PessoaApp, aoAbrir: () -> Unit, aoSeguir: () -> Unit) {
    val c = LocalCores.current
    val forma = RoundedCornerShape(EstagramRadius.md.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 72.dp).background(c.bgSurface, forma).border(1.dp, c.borderSubtle, forma).padding(EstagramSpacing.s3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.weight(1f).heightIn(min = EstagramBrand.targetDp.dp)
                .clickable(role = Role.Button, onClickLabel = "Abrir o perfil de @${p.usuario}", onClick = aoAbrir),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AvatarIniciais(p.nome, 44.dp, p.id)
            Spacer(Modifier.width(EstagramSpacing.s3.dp))
            Column(Modifier.weight(1f)) {
                Text(p.nome, style = MaterialTheme.typography.titleSmall, color = c.textPrimary, maxLines = 1)
                Text("@${p.usuario}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1)
                val detalhe = listOfNotNull(p.cargo?.takeIf { it.isNotBlank() }, p.setor?.takeIf { it.isNotBlank() }).joinToString(" · ")
                if (detalhe.isNotEmpty()) Text(detalhe, style = MaterialTheme.typography.bodySmall, color = c.textSecondary, maxLines = 1)
            }
        }
        if (!p.ehEu) {
            Spacer(Modifier.width(EstagramSpacing.s2.dp))
            BotaoSeguir(p.euSigo, p.usuario, aoSeguir)
        }
    }
}

@Composable
fun BotaoSeguir(sigo: Boolean, usuario: String, aoClicar: () -> Unit) {
    val m = Modifier.heightIn(min = EstagramBrand.targetDp.dp)
    if (sigo) OutlinedButton(onClick = aoClicar, modifier = m) { Text("Seguindo") }
    else Button(onClick = aoClicar, modifier = m) { Text("Seguir") }
}
