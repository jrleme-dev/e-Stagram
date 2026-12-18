package br.com.jrlemedev.estagram.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight

/** Acha os trechos `@usuario` num texto (3 a 30 letras minúsculas, números, `_` e `.`; sem ponto no fim). Só leitura de texto, sem rede. */
object TrechosMencao {
    private val PADRAO = Regex("(?<![A-Za-z0-9_.@])@([a-z0-9_.]{3,30})")

    fun achar(texto: String): List<IntRange> = PADRAO.findAll(texto).mapNotNull { m ->
        val nome = m.groupValues[1].trimEnd('.')
        if (nome.length < 3 || nome.startsWith('.')) null else m.range.first until (m.range.first + 1 + nome.length)
    }.toList()
}

/** O texto com cada menção no gradiente roxo→azul do projeto (o mesmo da web). O texto continua sendo texto puro. */
@Composable
fun textoComMencoes(texto: String, corPadrao: Color): AnnotatedString {
    val degrade = LocalCores.current.bordaDegrade
    return remember(texto, corPadrao, degrade) {
        val trechos = TrechosMencao.achar(texto)
        buildAnnotatedString {
            append(texto)
            addStyle(SpanStyle(color = corPadrao), 0, texto.length)
            if (degrade.size >= 2) for (r in trechos) {
                addStyle(SpanStyle(brush = Brush.linearGradient(degrade), fontWeight = FontWeight.SemiBold), r.first, r.last + 1)
            }
        }
    }
}

@Composable
fun TextoComMencoes(texto: String, corPadrao: Color, estilo: TextStyle, modifier: Modifier = Modifier) {
    Text(textoComMencoes(texto, corPadrao), modifier = modifier, style = estilo)
}
