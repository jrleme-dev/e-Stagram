// Validação e conversões do push na web. Sem "server-only" nem "use client": usado pelo servidor, pelo navegador e pelos testes.
// Espelha as regras do banco (que continua sendo a barreira final): só serviços de push conhecidos, para impedir que o
// servidor seja levado a enviar requisições a endereços arbitrários (SSRF).
const RE_ENDPOINT =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%[\]-]*$/;
const RE_P256DH = /^[A-Za-z0-9_-]{80,100}$/;
const RE_AUTH = /^[A-Za-z0-9_-]{16,32}$/;

export type DadosAssinatura = { endpoint: string; p256dh: string; auth: string };

export function endpointPermitido(v: unknown): v is string {
  return typeof v === "string" && v.length >= 40 && v.length <= 600 && RE_ENDPOINT.test(v);
}

export function dadosAssinaturaValidos(v: unknown): v is DadosAssinatura {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return endpointPermitido(o.endpoint) && typeof o.p256dh === "string" && RE_P256DH.test(o.p256dh) && typeof o.auth === "string" && RE_AUTH.test(o.auth);
}

// A chave pública VAPID vem em base64url; o navegador quer os bytes.
export function base64urlParaBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const saida = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) saida[i] = bin.charCodeAt(i);
  return saida;
}

export function bytesParaBase64url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type PreferenciasPush = { seguidor: boolean; curtida: boolean; comentario: boolean; instant: boolean; mencao: boolean; mensagem: boolean; evento: boolean };
export type EstadoPush = PreferenciasPush & { nesteAparelho: boolean; aparelhos: number };

export function preferenciasValidas(v: unknown): v is PreferenciasPush {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return ["seguidor", "curtida", "comentario", "instant", "mencao", "mensagem", "evento"].every((k) => typeof o[k] === "boolean");
}
