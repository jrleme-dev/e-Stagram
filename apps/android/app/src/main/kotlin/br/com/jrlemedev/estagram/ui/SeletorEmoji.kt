package br.com.jrlemedev.estagram.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.jrlemedev.estagram.design.EstagramBrand
import br.com.jrlemedev.estagram.design.EstagramSpacing

/** Emojis mais usados, agrupados (lista fixa e local; a mesma da versão web). */
object ListaEmoji {
    val grupos: List<Pair<String, List<String>>> = listOf(
        "Rostos" to listOf("😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😛", "😜", "🤪", "🤗", "🤔", "🤨", "😐", "😶", "🙄", "😏", "😴", "😎", "🤓", "🥳", "😢", "😭", "😤", "😡", "😱", "😳", "🥺", "😬", "🤯"),
        "Gestos" to listOf("👍", "👎", "👏", "🙌", "🙏", "💪", "👋", "🤝", "✌️", "🤞", "👌", "🤌", "👀", "🫶", "💅", "🤷", "🤦", "🙋"),
        "Corações" to listOf("❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💖", "💘", "✨", "⭐", "🌟", "💯", "🔥", "🎉", "🎊", "🏆"),
        "Coisas" to listOf("☕", "🍕", "🍔", "🍰", "🍺", "🥂", "🚀", "💡", "📌", "📎", "💻", "📱", "📷", "🎧", "🎮", "🌎", "🌈", "☀️", "🌙", "🐶", "🐱", "🌱"),
    )

    /** Junta o emoji ao fim do texto, respeitando o limite de caracteres do campo. */
    fun acrescentar(texto: String, emoji: String, limite: Int): String = if (texto.length + emoji.length > limite) texto else texto + emoji
}

/** Botão 😊 que abre uma folha com a grade de emojis; escolher chama [aoEscolher] e mantém a folha aberta. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BotaoEmoji(aoEscolher: (String) -> Unit, enabled: Boolean = true) {
    var aberto by remember { mutableStateOf(false) }
    TextButton(
        onClick = { aberto = true }, enabled = enabled,
        modifier = Modifier.heightIn(min = EstagramBrand.targetDp.dp).semantics { contentDescription = "Inserir emoji" },
    ) { Text("😊", style = MaterialTheme.typography.titleLarge) }
    if (aberto) {
        ModalBottomSheet(onDismissRequest = { aberto = false }) {
            val c = LocalCores.current
            LazyVerticalGrid(
                columns = GridCells.Adaptive(48.dp),
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = EstagramSpacing.s3.dp),
            ) {
                ListaEmoji.grupos.forEach { (nome, itens) ->
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Text(nome, color = c.textSecondary, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(vertical = EstagramSpacing.s2.dp))
                    }
                    items(itens) { e ->
                        Box(
                            Modifier.heightIn(min = 48.dp).clickable(onClickLabel = "Inserir $e") { aoEscolher(e) },
                            contentAlignment = Alignment.Center,
                        ) { Text(e, style = MaterialTheme.typography.headlineSmall) }
                    }
                }
            }
        }
    }
}
