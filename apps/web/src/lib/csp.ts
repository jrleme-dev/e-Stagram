// Política de segurança de conteúdo (CSP) montada por requisição, com nonce.
// Sem 'unsafe-inline' em script-src: só scripts com o nonce da requisição (e os que eles carregarem, via strict-dynamic).
// O guia do Next exige renderização dinâmica para isso (Cache Components/PPR é incompatível), então o app não usa
// cacheComponents. Ver .scratch/e-stagram/seguranca.md.

function origemSupabase(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

// Realtime (jogo da tela de manutenção) usa WebSocket no mesmo host do Supabase; 'self' e https: não cobrem wss:.
function wssSupabase(origem: string): string {
  return origem.replace(/^https:/, "wss:");
}

export function gerarNonce(): string {
  return btoa(crypto.randomUUID());
}

/** `emMoldura` só vale para o painel da prévia dos temas (dev ou PREVIEW_UI=1): permite a própria origem como moldura. */
export function montarCsp(nonce: string, ehDev: boolean, emMoldura = false): string {
  const supabase = origemSupabase();
  const diretivas = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${ehDev ? " 'unsafe-eval'" : ""}`,
    // Estilos: em produção só arquivos próprios e o nonce. O atributo style (tamanhos de avatar/skeleton) é liberado
    // à parte: não executa código.
    `style-src 'self' ${ehDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: blob:${supabase ? ` ${supabase}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${supabase ? ` ${supabase} ${wssSupabase(supabase)}` : ""}${ehDev ? " ws://localhost:* http://localhost:*" : ""}`,
    `media-src 'self' blob:${supabase ? ` ${supabase}` : ""}`,
    "object-src 'none'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    emMoldura ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
  ];
  if (!ehDev) diretivas.push("upgrade-insecure-requests");
  return diretivas.join("; ");
}
