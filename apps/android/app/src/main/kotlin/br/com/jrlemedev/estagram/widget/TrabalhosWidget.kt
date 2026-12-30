package br.com.jrlemedev.estagram.widget

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import br.com.jrlemedev.estagram.EstagramApp
import java.util.concurrent.TimeUnit

/** Agenda do widget no WorkManager. Nenhum dado da conta vai na agenda: só o sinal de que o pedido veio do botão. */
class AgendaWidgetWork(private val contexto: Context) : AgendaWidget {
    private val trabalhos get() = WorkManager.getInstance(contexto)
    private val comInternet = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED)

    override fun ligar() {
        trabalhos.enqueueUniquePeriodicWork(
            PERIODICO, ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<TrabalhoAtualizarWidget>(1, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 5, TimeUnit.MINUTES)
                .build(),
        )
    }

    override fun desligar() { listOf(PERIODICO, AGORA, VENCER).forEach { trabalhos.cancelUniqueWork(it) } }

    override fun atualizarAgora(manual: Boolean) {
        // O botão não repete um pedido já na fila (sem internet eles se acumulariam). O app entra na fila: um post apagado durante a consulta não pode ficar para a próxima hora.
        trabalhos.enqueueUniqueWork(
            AGORA, if (manual) ExistingWorkPolicy.KEEP else ExistingWorkPolicy.APPEND_OR_REPLACE,
            OneTimeWorkRequestBuilder<TrabalhoAtualizarWidget>().setConstraints(comInternet.build())
                .setInputData(workDataOf(TrabalhoAtualizarWidget.MANUAL to manual)).build(),
        )
    }

    override fun vencerEm(atrasoMs: Long) {
        trabalhos.enqueueUniqueWork(
            VENCER, ExistingWorkPolicy.REPLACE,
            OneTimeWorkRequestBuilder<TrabalhoVencerWidget>().setInitialDelay(atrasoMs, TimeUnit.MILLISECONDS).build(),
        )
    }

    private companion object {
        const val PERIODICO = "widget-periodico"
        const val AGORA = "widget-agora"
        const val VENCER = "widget-vencer"
    }
}

class TrabalhoAtualizarWidget(contexto: Context, parametros: WorkerParameters) : CoroutineWorker(contexto, parametros) {
    override suspend fun doWork(): Result {
        val app = applicationContext as? EstagramApp ?: return Result.success()
        val r = app.widgets.atualizar(manual = inputData.getBoolean(MANUAL, false))
        // Poucas tentativas: a próxima hora tenta de novo de qualquer jeito.
        return if (r == ControladorWidget.Resultado.TENTAR_DEPOIS && runAttemptCount < 2) Result.retry() else Result.success()
    }

    companion object { const val MANUAL = "manual" }
}

/** Roda sem exigir internet: é o que tira o conteúdo da tela depois de 24 horas em modo avião. */
class TrabalhoVencerWidget(contexto: Context, parametros: WorkerParameters) : CoroutineWorker(contexto, parametros) {
    override suspend fun doWork(): Result {
        (applicationContext as? EstagramApp)?.widgets?.vencer()
        return Result.success()
    }
}
