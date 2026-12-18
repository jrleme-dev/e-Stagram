package br.com.jrlemedev.estagram.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/**
 * Ícones do app: os mesmos traços da web (apps/web/src/components/ui/icons.tsx), viewBox 24, traço 1,75.
 * A cor sai do `tint` de quem usa (token semântico); aqui o preto é só marcador de forma.
 */
private fun icone(nome: String, preenchido: Boolean, vararg caminhos: String): ImageVector {
    val b = ImageVector.Builder(nome, 24.dp, 24.dp, 24f, 24f)
    for (d in caminhos) {
        b.addPath(
            pathData = addPathNodes(d),
            fill = if (preenchido) SolidColor(Color.Black) else null,
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 1.75f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
    }
    return b.build()
}

object Icones {
    val Inicio: ImageVector by lazy { icone("Inicio", false, "M3 11.5 12 4l9 7.5", "M5 10v10h14V10") }
    val Busca: ImageVector by lazy { icone("Busca", false, "M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "m20 20-3.5-3.5") }
    val Mais: ImageVector by lazy { icone("Mais", false, "M12 5v14M5 12h14") }
    val Coracao: ImageVector by lazy { icone("Coracao", false, "M12 20s-7.5-4.6-9-9.5C2 7 4.5 4.5 7.5 4.5c1.8 0 3.3.9 4.5 2.5 1.2-1.6 2.7-2.5 4.5-2.5 3 0 5.5 2.5 4.5 6C19.5 15.4 12 20 12 20Z") }
    val CoracaoCheio: ImageVector by lazy { icone("CoracaoCheio", true, "M12 20s-7.5-4.6-9-9.5C2 7 4.5 4.5 7.5 4.5c1.8 0 3.3.9 4.5 2.5 1.2-1.6 2.7-2.5 4.5-2.5 3 0 5.5 2.5 4.5 6C19.5 15.4 12 20 12 20Z") }
    val Comentario: ImageVector by lazy { icone("Comentario", false, "M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.2A8 8 0 1 1 21 12Z") }
    val Camera: ImageVector by lazy { icone("Camera", false, "M4 8h3l2-3h6l2 3h3v11H4V8Z", "M8.5 13.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0") }
    val Chat: ImageVector by lazy { icone("Chat", false, "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z", "M8 10.5h.01M12 10.5h.01M16 10.5h.01") }
    val Sino: ImageVector by lazy { icone("Sino", false, "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z", "M10 21h4") }
    val Pessoa: ImageVector by lazy { icone("Pessoa", false, "M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M4 21a8 8 0 0 1 16 0") }
    val Pessoas: ImageVector by lazy { icone("Pessoas", false, "M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0", "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5") }
    val Imagem: ImageVector by lazy { icone("Imagem", false, "M5.0 4.0h14.0a2.0 2.0 0 0 1 2.0 2.0v12.0a2.0 2.0 0 0 1 -2.0 2.0h-14.0a2.0 2.0 0 0 1 -2.0 -2.0v-12.0a2.0 2.0 0 0 1 2.0 -2.0Z", "M7.5 10a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0", "m21 16-5-5-9 9") }
    val Opcoes: ImageVector by lazy { icone("Opcoes", false, "M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0", "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0", "M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0") }
    val Fechar: ImageVector by lazy { icone("Fechar", false, "M6 6l12 12M18 6 6 18") }
    val Voltar: ImageVector by lazy { icone("Voltar", false, "m15 18-6-6 6-6") }
    val Info: ImageVector by lazy { icone("Info", false, "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M12 11v5M12 8v.1") }
    val Lapis: ImageVector by lazy { icone("Lapis", false, "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z", "m14.5 6.5 3 3") }
    val Lixeira: ImageVector by lazy { icone("Lixeira", false, "M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v6M14 11v6") }
    val Escudo: ImageVector by lazy { icone("Escudo", false, "M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z", "m9 12 2 2 4-4") }
    val Enquete: ImageVector by lazy { icone("Enquete", false, "M5 20V11M12 20V4M19 20v-6") }
    val Check: ImageVector by lazy { icone("Check", false, "m5 12.5 4.5 4.5L19 7.5") }
    val Sair: ImageVector by lazy { icone("Sair", false, "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4", "m16 17 5-5-5-5", "M21 12H9") }
}
