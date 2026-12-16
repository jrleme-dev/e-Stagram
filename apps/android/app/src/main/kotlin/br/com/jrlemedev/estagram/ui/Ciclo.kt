package br.com.jrlemedev.estagram.ui

import android.content.Context
import android.content.ContextWrapper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.repeatOnLifecycle

/** Roda o bloco só enquanto o app está visível (em segundo plano a coleta para; ao voltar, recomeça). */
@Composable
fun EnquantoVisivel(chave: Any? = Unit, bloco: suspend () -> Unit) {
    var contexto: Context = LocalContext.current
    while (contexto is ContextWrapper && contexto !is LifecycleOwner) contexto = contexto.baseContext
    val dono = contexto as? LifecycleOwner
    LaunchedEffect(chave, dono) {
        if (dono == null) bloco() else dono.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { bloco() }
    }
}
