package br.com.jrlemedev.estagram.rede

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged

/** Avisa quando o aparelho ganha ou perde internet (true = conectado). Só o aviso do sistema; o servidor é quem confirma. */
fun observarRede(contexto: Context): Flow<Boolean> = callbackFlow {
    val gerente = contexto.applicationContext.getSystemService(ConnectivityManager::class.java)
    if (gerente == null) { trySend(true); close(); return@callbackFlow }
    val retorno = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { trySend(true) }
        override fun onLost(network: Network) { trySend(false) }
        override fun onCapabilitiesChanged(network: Network, c: NetworkCapabilities) {
            trySend(c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        }
    }
    try {
        gerente.registerDefaultNetworkCallback(retorno)
    } catch (_: SecurityException) {
        trySend(true); close(); return@callbackFlow
    }
    awaitClose { runCatching { gerente.unregisterNetworkCallback(retorno) } }
}.distinctUntilChanged()
