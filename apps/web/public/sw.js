// Service worker do e-Stagram. Regras de segurança (política de cache privado aprovada em 15/12/2026):
//  - NUNCA guarda resposta autenticada (HTML de feed, perfil, RSC, ações, JSON, imagens assinadas).
//  - Guarda só: (1) arquivos estáticos versionados de /_next/static e /icons (públicos, sem dado de conta) e
//    (2) a página pública /offline, usada quando uma navegação falha por falta de conexão.
//  - O feed salvo para leitura offline fica no localStorage da página (só texto, por conta, 24 h), não aqui.
const VERSAO = "v1";
const ESTATICO = "estagram-estatico-" + VERSAO;
const OFFLINE = "estagram-offline-" + VERSAO;
const URL_OFFLINE = "/offline";
const MAX_ESTATICO = 80;
const RENOVAR_OFFLINE_MS = 60 * 60 * 1000;
let ultimaRenovacao = 0;

// Baixa /offline e os arquivos de /_next/static que ela usa, para a tela abrir sem conexão.
async function guardarOffline() {
  const res = await fetch(URL_OFFLINE, { credentials: "omit", cache: "reload" });
  // Redirecionamento (ex.: para /entrar) ou erro: não guarda.
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  await (await caches.open(OFFLINE)).put(URL_OFFLINE, res);
  const arquivos = new Set();
  for (const m of html.matchAll(/(?:href|src)="(\/_next\/static\/[^"?#]+)"/g)) arquivos.add(m[1]);
  const cache = await caches.open(ESTATICO);
  await Promise.all([...arquivos].map(async (u) => {
    try {
      if (!(await cache.match(u))) {
        const r = await fetch(u, { credentials: "omit" });
        if (r.ok) await cache.put(u, r);
      }
    } catch {
      // arquivo isolado que falhou: a tela ainda funciona sem ele
    }
  }));
}

async function aparar(cache) {
  const chaves = await cache.keys();
  for (let i = 0; i < chaves.length - MAX_ESTATICO; i++) await cache.delete(chaves[i]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(guardarOffline().catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith("estagram-") && n !== ESTATICO && n !== OFFLINE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navegação: sempre a rede. Só se a rede falhar mostra a tela offline. Nada é guardado daqui.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(
        (res) => {
          // Mantém a tela offline em dia com o último deploy (no máximo 1 vez por hora).
          if (res.ok && Date.now() - ultimaRenovacao > RENOVAR_OFFLINE_MS) {
            ultimaRenovacao = Date.now();
            event.waitUntil(guardarOffline().catch(() => undefined));
          }
          return res;
        },
        async () => (await caches.match(URL_OFFLINE, { cacheName: OFFLINE })) || Response.error(),
      ),
    );
    return;
  }

  // Arquivos estáticos com hash no nome (imutáveis) e ícones: primeiro o cache.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(ESTATICO).then(async (cache) => {
        const guardado = await cache.match(req);
        if (guardado) return guardado;
        const res = await fetch(req);
        if (res.ok && res.type === "basic") {
          await cache.put(req, res.clone());
          event.waitUntil(aparar(cache));
        }
        return res;
      }),
    );
  }
  // Todo o resto (RSC, dados, imagens assinadas) passa direto pela rede, sem cache.
});

// --- Push (fatia 9) ---
// O servidor manda só {t: título, c: texto curto, u: caminho, g: etiqueta}. Nada de conteúdo de post, comentário ou foto.
// O caminho é conferido aqui de novo: só caminhos internos, para um push forjado nunca abrir outro site.
function caminhoSeguro(u) {
  if (typeof u !== "string" || u.length > 200 || !u.startsWith("/") || u.startsWith("//") || u.startsWith("/\\") || /[\u0000-\u001f\u007f]/.test(u)) return "/notificacoes";
  return u;
}

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = {};
  }
  const texto = typeof d.c === "string" && d.c ? d.c.slice(0, 200) : "Você tem uma notificação nova";
  event.waitUntil(
    self.registration.showNotification("e-Stagram", {
      body: texto,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: typeof d.g === "string" ? d.g.slice(0, 80) : undefined,
      lang: "pt-BR",
      data: { u: caminhoSeguro(d.u) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const alvo = new URL(caminhoSeguro(event.notification.data && event.notification.data.u), self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (janelas) => {
      for (const j of janelas) {
        if (j.url.startsWith(self.location.origin) && "focus" in j) {
          await j.focus();
          if ("navigate" in j) await j.navigate(alvo).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(alvo);
    }),
  );
});
