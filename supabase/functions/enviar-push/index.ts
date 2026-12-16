// Envio de push na web (fatia 9). Chamada só pelo banco (gatilho em notificacao via pg_net), com um token gerado no Vault.
// verify_jwt = false de propósito: a autenticação é o token, conferido por verificar_token_push (só service_role).
// A resposta traz só contagens. O texto do push nunca inclui conteúdo de post, comentário ou foto.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Defesa em profundidade contra SSRF: só serviços de push conhecidos (o banco já exige o mesmo ao gravar).
const RE_ENDPOINT = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
const ASSUNTO_PADRAO = "https://github.com/jrleme-dev/e-Stagram";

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

  let corpo: { acao?: string; notificacao?: string } = {};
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

  const idNotificacao = corpo.notificacao;
  if (typeof idNotificacao !== "string" || !RE_UUID.test(idNotificacao)) return json({ erro: "corpo_invalido" }, 400);

  const { data: prep, error: erroPrep } = await supabase.rpc("push_preparar", { p_notificacao: idNotificacao });
  if (erroPrep) return json({ erro: "falha_preparar" }, 500);
  if (!prep) return json({ enviados: 0 });

  const assinaturas = (prep.assinaturas ?? []) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;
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
  await supabase.rpc("push_resultado", { p_ok: ok_ids, p_falha: falha_ids, p_gone: gone_ids });
  return json({ enviados: ok_ids.length, falhas: falha_ids.length, removidos: gone_ids.length });
});
