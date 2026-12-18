// Rotas públicas (sem sessão) e validação de redirecionamento (anti open redirect).
// /offline, /manifest.webmanifest e /sw.js são públicos: o navegador os busca sem sessão (instalação e modo offline).
// /redefinir-senha recebe o link de recuperação enviado por e-mail (o token vai na URL; a página não mostra dado de conta).
// /api/status só diz se há manutenção (o app Android consulta sem sessão). Nenhum deles contém dado de conta.
const PUBLICAS_EXATAS = new Set(["/entrar", "/termos", "/privacidade", "/offline", "/manifest.webmanifest", "/sw.js", "/redefinir-senha", "/esqueci-senha", "/api/status"]);
const PUBLICAS_PREFIXO = ["/convite/"];

export function rotaPublica(caminho: string): boolean {
  return PUBLICAS_EXATAS.has(caminho) || PUBLICAS_PREFIXO.some((p) => caminho.startsWith(p));
}

// Só aceita caminho interno simples. Rejeita "//host", "/\host", esquemas, controle e caminhos de autenticação.
export function destinoSeguro(valor: string | null | undefined, padrao = "/"): string {
  if (!valor || valor.length > 200) return padrao;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return padrao;
  if (/[\u0000-\u001f\u007f\\]/.test(valor)) return padrao;
  try {
    const u = new URL(valor, "http://interno.invalid");
    if (u.origin !== "http://interno.invalid") return padrao;
    if (rotaPublica(u.pathname)) return padrao;
    return u.pathname + u.search;
  } catch {
    return padrao;
  }
}
