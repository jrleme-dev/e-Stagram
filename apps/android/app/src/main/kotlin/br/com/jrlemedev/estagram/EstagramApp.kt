package br.com.jrlemedev.estagram

import android.app.Application
import br.com.jrlemedev.estagram.boasvindas.BoasVindasPrefs
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.cache.CacheSqlite
import br.com.jrlemedev.estagram.cache.CifraKeystore
import br.com.jrlemedev.estagram.rede.CarregadorImagens
import br.com.jrlemedev.estagram.sessao.ArmazemKeystore
import br.com.jrlemedev.estagram.sessao.PreferenciasAcesso
import br.com.jrlemedev.estagram.sessao.PreferenciasAcessoSp
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

class EstagramApp : Application() {
    lateinit var api: SupabaseApi
        private set
    lateinit var boasVindas: BoasVindasPrefs
        private set
    lateinit var tema: br.com.jrlemedev.estagram.ui.PreferenciaTema
        private set
    lateinit var imagens: CarregadorImagens
        private set
    lateinit var festivos: br.com.jrlemedev.estagram.festivos.ControleFestivo
        private set
    lateinit var acesso: PreferenciasAcesso
        private set
    lateinit var cache: CacheLocal
        private set
    lateinit var push: br.com.jrlemedev.estagram.push.ControladorPush
        private set
    lateinit var widgets: br.com.jrlemedev.estagram.widget.ControladorWidget
        private set

    override fun onCreate() {
        super.onCreate()
        boasVindas = BoasVindasPrefs(this)
        tema = br.com.jrlemedev.estagram.ui.PreferenciaTema(this)
        acesso = PreferenciasAcessoSp(this)
        festivos = br.com.jrlemedev.estagram.festivos.ControleFestivo(br.com.jrlemedev.estagram.festivos.ArmazemFestivoSp(this))
        cache = CacheSqlite(this, CifraKeystore())
        val http = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .callTimeout(30, TimeUnit.SECONDS)
            .followRedirects(false) // a API não redireciona; um redirecionamento seria sinal de problema
            .build()
        api = SupabaseApi(
            baseUrl = BuildConfig.SUPABASE_URL,
            chavePublicavel = BuildConfig.SUPABASE_CHAVE_PUBLICAVEL,
            http = http,
            armazem = ArmazemKeystore(this),
        )
        imagens = CarregadorImagens(api)
        push = br.com.jrlemedev.estagram.push.ControladorPush(api, br.com.jrlemedev.estagram.push.PushPrefsSp(this), br.com.jrlemedev.estagram.push.ProvedorTokenFirebase(this))
        val status = br.com.jrlemedev.estagram.rede.StatusServico(BuildConfig.STATUS_URL, http)
        widgets = br.com.jrlemedev.estagram.widget.ControladorWidget(
            api = api, cache = cache,
            armazem = br.com.jrlemedev.estagram.widget.ArmazemWidgetSp(this),
            agenda = br.com.jrlemedev.estagram.widget.AgendaWidgetWork(this),
            idsNaTela = { br.com.jrlemedev.estagram.widget.WidgetsNaTela.ids(this) },
            emManutencao = status::emManutencao,
            aoMudar = { br.com.jrlemedev.estagram.widget.WidgetsNaTela.redesenhar(this) },
        )
    }
}
