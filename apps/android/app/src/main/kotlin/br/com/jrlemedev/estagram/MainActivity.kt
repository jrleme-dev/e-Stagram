package br.com.jrlemedev.estagram

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import br.com.jrlemedev.estagram.design.EstagramDarkColors
import br.com.jrlemedev.estagram.design.EstagramLightColors

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { Inicio() }
    }
}

@Composable
private fun Inicio() {
    val escuro = isSystemInDarkTheme()
    val fundo = if (escuro) EstagramDarkColors.bgCanvas else EstagramLightColors.bgCanvas
    val texto = if (escuro) EstagramDarkColors.textPrimary else EstagramLightColors.textPrimary
    Box(Modifier.fillMaxSize().background(fundo), contentAlignment = Alignment.Center) {
        Text("e-Stagram", color = texto)
    }
}
