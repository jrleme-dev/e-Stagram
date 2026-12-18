// Envio de push na web (fatia 9) e no Android (FCM, ticket 45) e das mensagens diretas (48d). Chamada só pelo banco (gatilhos em notificacao e mensagem via pg_net), com um token gerado no Vault.
// verify_jwt = false de propósito: a autenticação é o token, conferido por verificar_token_push (só service_role).
// A resposta traz só contagens. O texto do push nunca inclui conteúdo de post, comentário ou foto.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Defesa em profundidade contra SSRF: só serviços de push conhecidos (o banco já exige o mesmo ao gravar).
const RE_ENDPOINT = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
const ASSUNTO_PADRAO = "https://github.com/jrleme-dev/e-Stagram";

// --- Android (FCM HTTP v1) ---
// A credencial de servidor do Firebase fica só no segredo FCM_SERVICE_ACCOUNT desta função. Os endereços são fixos (sem SSRF).
const RE_TOKEN_FCM = /^[A-Za-z0-9_:.-]{80,400}$/;
const RE_CONTA_EMAIL = /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/;
const RE_PROJETO = /^[a-z0-9-]{4,40}$/;
const URL_TOKEN_GOOGLE = "https://oauth2.googleapis.com/token";
let acessoFcm: { valor: string; expiraEm: number; projeto: string } | null = null;

function pemParaBytes(pem: string): Uint8Array<ArrayBuffer> {
  const base = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  return Uint8Array.from(atob(base), (c) => c.charCodeAt(0));
}

async function obterAcessoFcm(): Promise<{ valor: string; projeto: string } | null> {
  const bruto = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!bruto) return null;
  const agora = Math.floor(Date.now() / 1000);
  if (acessoFcm && acessoFcm.expiraEm - 300 > agora) return { valor: acessoFcm.valor, projeto: acessoFcm.projeto };
  let conta: { client_email?: string; private_key?: string; project_id?: string };
  try {
    conta = JSON.parse(bruto);
  } catch {
    return null;
  }
  const { client_email: email, private_key: chave, project_id: projeto } = conta;
  if (!email || !chave || !projeto || !RE_CONTA_EMAIL.test(email) || !RE_PROJETO.test(projeto) || !chave.includes("BEGIN PRIVATE KEY")) return null;
  const enc = new TextEncoder();
  const cabecalho = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const reivindicacao = b64url(enc.encode(JSON.stringify({
    iss: email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: URL_TOKEN_GOOGLE, iat: agora, exp: agora + 3600,
  })));
  const chaveAssinatura = await crypto.subtle.importKey(
    "pkcs8", pemParaBytes(chave), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chaveAssinatura, enc.encode(`${cabecalho}.${reivindicacao}`)));
  const jwt = `${cabecalho}.${reivindicacao}.${b64url(assinatura)}`;
  const resp = await fetch(URL_TOKEN_GOOGLE, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return null;
  const dados = await resp.json() as { access_token?: string; expires_in?: number };
  if (!dados.access_token) return null;
  acessoFcm = { valor: dados.access_token, expiraEm: agora + (dados.expires_in ?? 3000), projeto };
  return { valor: acessoFcm.valor, projeto };
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlParaBytes(s: string): Uint8Array {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave || token.length < 32) return new Response(null, { status: 401 });

  const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: ok } = await supabase.rpc("verificar_token_push", { p_token: token });
  if (ok !== true) return new Response(null, { status: 401 });

  let corpo: { acao?: string; notificacao?: string; mensagem?: number } = {};
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "corpo_invalido" }, 400);
  }

  // Chaves VAPID: gera uma vez, grava no Vault. A privada nunca sai do servidor.
  const { data: chaves } = await supabase.rpc("vapid_obter");
  let { publica, privada, assunto } = (chaves?.[0] ?? {}) as { publica?: string | null; privada?: string | null; assunto?: string | null };
  if (!publica || !privada) {
    const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
    if (!jwk.x || !jwk.y || !jwk.d) return json({ erro: "falha_gerar" }, 500);
    const pub = new Uint8Array(65);
    pub[0] = 4;
    pub.set(b64urlParaBytes(jwk.x), 1);
    pub.set(b64urlParaBytes(jwk.y), 33);
    publica = b64url(pub);
    privada = jwk.d;
    const { error } = await supabase.rpc("vapid_gravar", { p_publica: publica, p_privada: privada });
    if (error) return json({ erro: "falha_gravar" }, 500);
    // Se outra chamada gravou antes, vale a que está no banco.
    const { data: de_novo } = await supabase.rpc("vapid_obter");
    publica = de_novo?.[0]?.publica ?? publica;
    privada = de_novo?.[0]?.privada ?? privada;
  }
  if (corpo.acao === "gerar") return json({ chaves: true });

  // Dois tipos de disparo: notificação (uuid) ou mensagem direta (id inteiro). O banco decide se há o que enviar.
  const idNotificacao = corpo.notificacao;
  const idMensagem = corpo.mensagem;
  const ehMensagem = idMensagem !== undefined;
  if (ehMensagem) {
    if (typeof idMensagem !== "number" || !Number.isSafeInteger(idMensagem) || idMensagem <= 0) return json({ erro: "corpo_invalido" }, 400);
  } else if (typeof idNotificacao !== "string" || !RE_UUID.test(idNotificacao)) return json({ erro: "corpo_invalido" }, 400);

  const { data: prep, error: erroPrep } = ehMensagem
    ? await supabase.rpc("push_preparar_mensagem", { p_mensagem: idMensagem })
    : await supabase.rpc("push_preparar", { p_notificacao: idNotificacao });
  if (erroPrep) return json({ erro: "falha_preparar" }, 500);
  if (!prep) return json({ enviados: 0 });

  const assinaturas = (prep.assinaturas ?? []) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;
  const aparelhos = (prep.android ?? []) as Array<{ id: string; token: string }>;
  webpush.setVapidDetails(assunto && /^(https:\/\/|mailto:)/.test(assunto) ? assunto : ASSUNTO_PADRAO, publica!, privada!);
  const carga = JSON.stringify({ t: "e-Stagram", c: prep.corpo, u: prep.url, g: prep.tag });

  const ok_ids: string[] = [];
  const falha_ids: string[] = [];
  const gone_ids: string[] = [];
  await Promise.all(assinaturas.map(async (a) => {
    if (!RE_ENDPOINT.test(a.endpoint)) {
      gone_ids.push(a.id);
      return;
    }
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, carga, {
        TTL: 3600,
        urgency: "normal",
        timeout: 8000,
      });
      ok_ids.push(a.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone_ids.push(a.id);
      else falha_ids.push(a.id);
    }
  }));
  if (assinaturas.length > 0) await supabase.rpc("push_resultado", { p_ok: ok_ids, p_falha: falha_ids, p_gone: gone_ids });

  // Android: mensagem só de dados (o app monta a notificação); nunca leva conteúdo de post, comentário ou foto.
  const a_ok: string[] = [];
  const a_falha: string[] = [];
  const a_gone: string[] = [];
  if (aparelhos.length > 0) {
    let acesso: { valor: string; projeto: string } | null = null;
    try {
      acesso = await obterAcessoFcm();
    } catch {
      acesso = null;
    }
    await Promise.all(aparelhos.map(async (a) => {
      if (!acesso || !RE_TOKEN_FCM.test(a.token)) {
        (acesso ? a_gone : a_falha).push(a.id);
        return;
      }
      try {
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${acesso.projeto}/messages:send`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${acesso.valor}` },
          body: JSON.stringify({
            message: {
              token: a.token,
              data: { t: "e-Stagram", c: String(prep.corpo), u: String(prep.url), g: String(prep.tag) },
              android: { priority: "HIGH", ttl: "3600s" },
            },
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) a_ok.push(a.id);
        else if (r.status === 404) a_gone.push(a.id); // token desinstalado (UNREGISTERED); os outros erros contam falha e saem na 5ª
        else a_falha.push(a.id);
        await r.body?.cancel();
      } catch {
        a_falha.push(a.id);
      }
    }));
    await supabase.rpc("push_resultado_android", { p_ok: a_ok, p_falha: a_falha, p_gone: a_gone });
  }
  return json({
    enviados: ok_ids.length + a_ok.length, falhas: falha_ids.length + a_falha.length, removidos: gone_ids.length + a_gone.length,
  });
});
