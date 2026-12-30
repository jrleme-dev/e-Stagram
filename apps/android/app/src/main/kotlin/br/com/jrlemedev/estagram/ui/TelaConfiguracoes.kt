package br.com.jrlemedev.estagram.ui

import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.configuracoes.ConfiguracoesViewModel
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramRadius
import br.com.jrlemedev.estagram.design.EstagramSpacing
import br.com.jrlemedev.estagram.sessao.Validacao

/** Editar perfil, foto de perfil e Instants silenciados. 2FA e exclusão da conta ficam na versão web. */
@Composable
fun TelaConfiguracoes(modelo: ConfiguracoesViewModel, aoVoltar: () -> Unit) {
    val c = LocalCores.current
    BackHandler(onBack = aoVoltar)
    val s by modelo.estado.collectAsState()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(s.aviso) { s.aviso?.let { snack.showSnackbar(it); modelo.limparAviso() } }
    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { modelo.trocarFoto(it.toString()) } }

    Column(Modifier.fillMaxSize().background(c.bgCanvas).imePadding()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(EstagramBrand.targetDp.dp).clickable(role = Role.Button, onClickLabel = "Voltar", onClick = aoVoltar),
                contentAlignment = Alignment.Center,
            ) { Icon(Icones.Voltar, null, tint = c.textPrimary, modifier = Modifier.size(24.dp)) }
            Text("Preferências", style = MaterialTheme.typography.titleLarge, color = c.textPrimary, modifier = Modifier.semantics { heading() })
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            val p = s.perfil
            when {
                p == null && s.carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                p == null -> Column(Modifier.fillMaxSize().padding(EstagramSpacing.s4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Text(s.erro ?: "Não foi possível carregar.", color = c.textSecondary)
                    TextButton(onClick = modelo::carregar) { Text("Tentar de novo") }
                }
                else -> {
                    var nome by rememberSaveable(p.id) { mutableStateOf(p.nome) }
                    var usuario by rememberSaveable(p.id) { mutableStateOf(p.usuario) }
                    var bio by rememberSaveable(p.id) { mutableStateOf(p.bio) }
                    var cargo by rememberSaveable(p.id) { mutableStateOf(p.cargo.orEmpty()) }
                    var setor by rememberSaveable(p.id) { mutableStateOf(p.setor.orEmpty()) }
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(EstagramSpacing.s4.dp),
                        verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp),
                    ) {
                        val imagensApp = LocalImagens.current
                        androidx.compose.runtime.LaunchedEffect(s.foto, p.avatarPath) { imagensApp?.esquecerAvatar(p.id) }
                        Grupo("Conta")
                        Secao("Foto de perfil")
                        Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s3.dp), verticalAlignment = Alignment.CenterVertically) {
                            val bmp = remember(s.foto) { s.foto?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
                            if (bmp != null) {
                                Image(bmp, "Sua foto de perfil", Modifier.size(72.dp).clip(CircleShape), contentScale = ContentScale.Crop)
                            } else AvatarIniciais(nome.ifBlank { p.nome }, 72.dp)
                            Column(verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(EstagramSpacing.s2.dp), verticalAlignment = Alignment.CenterVertically) {
                                    // Só ícones (lápis e lixeira); o texto fica na descrição para o leitor de tela.
                                    androidx.compose.material3.FilledTonalIconButton(
                                        onClick = { escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                                        enabled = !s.trocandoFoto, modifier = Modifier.size(EstagramBrand.targetDp.dp),
                                    ) {
                                        if (s.trocandoFoto) androidx.compose.material3.CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                                        else androidx.compose.material3.Icon(Icones.Lapis, if (p.avatarPath != null) "Trocar foto" else "Escolher foto")
                                    }
                                    if (p.avatarPath != null) {
                                        androidx.compose.material3.IconButton(onClick = modelo::removerFoto, enabled = !s.trocandoFoto, modifier = Modifier.size(EstagramBrand.targetDp.dp)) {
                                            androidx.compose.material3.Icon(Icones.Lixeira, "Remover foto", tint = c.statusError)
                                        }
                                    }
                                }
                            }
                        }

                        Secao("Perfil")
                        OutlinedTextField(nome, { nome = it.take(80) }, Modifier.fillMaxWidth(), label = { Text("Nome") }, singleLine = true, enabled = !s.salvando,
                            supportingText = { Text("${Validacao.pontos(nome.trim())}/60") }, isError = Validacao.pontos(nome.trim()) > 60)
                        OutlinedTextField(usuario, { usuario = it.take(40) }, Modifier.fillMaxWidth(), label = { Text("Usuário (@)") }, singleLine = true, enabled = !s.salvando,
                            supportingText = { Text("Só pode ser trocado uma vez a cada 30 dias.") })
                        OutlinedTextField(bio, { bio = it.take(200) }, Modifier.fillMaxWidth(), label = { Text("Bio") }, minLines = 2, maxLines = 4, enabled = !s.salvando,
                            supportingText = { Text("${Validacao.pontos(bio)}/160") }, isError = Validacao.pontos(bio) > 160)
                        OutlinedTextField(cargo, { cargo = it.take(80) }, Modifier.fillMaxWidth(), label = { Text("Cargo (opcional)") }, singleLine = true, enabled = !s.salvando)
                        SeletorSetor(setor, setorAtual = p.setor, habilitado = !s.salvando) { setor = it }
                        BotaoCarregando(
                            "Salvar perfil", "Salvando…", s.salvando, modifier = Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp),
                        ) { modelo.salvar(nome, usuario, bio, cargo, setor) }

                        Secao("Data de aniversário (opcional)")
                        CampoAniversario(LocalAniversarios.current, p.id)

                        Secao("Instants silenciados")
                        if (s.silenciados.isEmpty()) {
                            Text("Você não silenciou ninguém.", color = c.textSecondary)
                        } else s.silenciados.forEach { x ->
                            Row(
                                Modifier.fillMaxWidth().background(c.bgSurface, RoundedCornerShape(EstagramRadius.md.dp)).padding(horizontal = EstagramSpacing.s3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f).padding(vertical = EstagramSpacing.s2.dp)) {
                                    Text(x.nome, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
                                    Text("@${x.usuario}", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
                                }
                                OutlinedButton(onClick = { modelo.desilenciar(x.usuario) }, modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp)) { Text("Deixar de silenciar") }
                            }
                        }

                        Grupo("Privacidade")
                        Secao("Avisos no aparelho")
                        ConfigPush()

                        Secao("Status online")
                        ConfigPresenca()

                        Grupo("Aparência")
                        SeletorTema()
                        PreferenciaFestivos()
                        PreferenciaAnimacoes()
                        Secao("Widget na tela inicial")
                        ConfigWidgets()

                        Grupo("Segurança")
                        Secao("Segurança e conta")
                        Text(
                            "Verificação em duas etapas (2FA), exportação e exclusão da conta ficam na versão web do e-Stagram.",
                            color = c.textSecondary, style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
            SnackbarHost(snack, Modifier.align(Alignment.BottomCenter))
        }
    }
}

/** Título de grupo (Conta, Privacidade, Aparência, Segurança): separa os blocos da lista longa. */
@Composable
private fun Grupo(titulo: String) {
    val c = LocalCores.current
    Column(Modifier.fillMaxWidth().padding(top = EstagramSpacing.s3.dp)) {
        Box(Modifier.fillMaxWidth().size(width = 0.dp, height = 1.dp).background(c.borderSubtle))
        Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.actionLink, modifier = Modifier.padding(top = EstagramSpacing.s3.dp).semantics { heading() })
    }
}

/** Tema manual: Sistema, Escuro ou Claro. A escolha fica só neste aparelho. */
@Composable
private fun SeletorTema() {
    val c = LocalCores.current
    val controle = LocalControleTema.current
    Text("Tema", style = MaterialTheme.typography.titleSmall, color = c.textPrimary, modifier = Modifier.semantics { heading() })
    Column(Modifier.fillMaxWidth().selectableGroup(), verticalArrangement = Arrangement.spacedBy(EstagramSpacing.s1.dp)) {
        ModoTema.entries.forEach { m ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp).clip(RoundedCornerShape(EstagramRadius.md.dp))
                    .selectable(selected = controle.modo == m, role = Role.RadioButton, onClick = { controle.alterar(m) }),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                androidx.compose.material3.RadioButton(selected = controle.modo == m, onClick = null)
                Spacer(Modifier.width(EstagramSpacing.s2.dp))
                Text(m.rotulo, color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun Secao(titulo: String) {
    Text(titulo, style = MaterialTheme.typography.titleSmall, color = LocalCores.current.textPrimary, modifier = Modifier.semantics { heading() })
}

/** Lista de setores (DS, TI, SUP…); "Não informar" limpa. Um setor antigo, de texto livre, aparece até a pessoa trocar. */
@Composable
private fun SeletorSetor(setor: String, setorAtual: String?, habilitado: Boolean, aoEscolher: (String) -> Unit) {
    var aberto by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    val opcoes = buildList {
        add("")
        setorAtual?.takeIf { it.isNotBlank() && it !in br.com.jrlemedev.estagram.configuracoes.ValidacaoPerfil.SETORES }?.let { add(it) }
        addAll(br.com.jrlemedev.estagram.configuracoes.ValidacaoPerfil.SETORES)
    }
    // Campo somente leitura que abre um menu; o toque fica numa camada por cima (o campo desabilitado/readOnly não recebe toque).
    Box {
        OutlinedTextField(
            value = setor.ifEmpty { "Não informar" }, onValueChange = {}, readOnly = true, enabled = habilitado, singleLine = true,
            label = { Text("Setor (opcional)") },
            trailingIcon = { androidx.compose.material3.Icon(Icones.Voltar, null, Modifier.rotate(-90f)) },
            modifier = Modifier.fillMaxWidth(),
        )
        Box(
            Modifier.matchParentSize().clickable(enabled = habilitado, role = Role.DropdownList, onClickLabel = "Escolher o setor") { aberto = true }
                .semantics { contentDescription = "Setor: ${setor.ifEmpty { "não informado" }}" },
        )
        androidx.compose.material3.DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }) {
            opcoes.forEach { o ->
                androidx.compose.material3.DropdownMenuItem(text = { Text(o.ifEmpty { "Não informar" }) }, onClick = { aoEscolher(o); aberto = false })
            }
        }
    }
}

/** Temas de datas festivas (Natal, Ano Novo, Páscoa...): liga ou desliga só neste aparelho. Padrão: ligado. */
@Composable
private fun PreferenciaFestivos() {
    val controle = LocalControleFestivo.current ?: return
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
            .toggleable(value = controle.ativo, role = Role.Switch, onValueChange = { controle.alterarAtivo(it) }),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Temas de datas festivas", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
            Text(
                "Natal, Ano Novo, Páscoa e outras datas mudam as cores, o logotipo e mostram uma saudação no início. Vale só para este aparelho.",
                color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
            )
        }
        androidx.compose.material3.Switch(checked = controle.ativo, onCheckedChange = null)
    }
    // "Efeitos decorativos" (51e): aninhada ao tema; desligar o tema desabilita (e preserva) esta escolha.
    Row(
        Modifier.fillMaxWidth().padding(start = EstagramSpacing.s4.dp).heightIn(min = EstagramBrand.targetDp.dp)
            .toggleable(value = controle.efeitos, enabled = controle.ativo, role = Role.Switch, onValueChange = { controle.alterarEfeitos(it) }),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Efeitos decorativos", color = if (controle.ativo) c.textPrimary else c.textMuted, style = MaterialTheme.typography.bodyMedium)
            Text(
                "Enfeites nos botões, filetes, motivos nos cartões de destaque e faixa no topo. As cores do tema continuam.",
                color = c.textSecondary, style = MaterialTheme.typography.bodySmall,
            )
        }
        androidx.compose.material3.Switch(checked = controle.efeitos, onCheckedChange = null, enabled = controle.ativo)
    }
}

/** "Remover animações" (51e): vale para o app todo, além da escala de animações do sistema. Padrão: desligado. */
@Composable
fun PreferenciaAnimacoes() {
    val controle = LocalControleFestivo.current ?: return
    val c = LocalCores.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = EstagramBrand.targetDp.dp)
            .toggleable(value = controle.removerAnimacoes, role = Role.Switch, onValueChange = { controle.alterarRemoverAnimacoes(it) }),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Remover animações", color = c.textPrimary, style = MaterialTheme.typography.bodyMedium)
            Text("Desliga o brilho do tema e o destaque animado de eventos. Vale só para este aparelho.", color = c.textSecondary, style = MaterialTheme.typography.bodySmall)
        }
        androidx.compose.material3.Switch(checked = controle.removerAnimacoes, onCheckedChange = null)
    }
}
