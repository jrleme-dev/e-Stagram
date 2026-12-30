import { NextResponse, type NextRequest } from "next/server";
import { gerarNonce, montarCsp } from "@/lib/csp";
import { abertaNoPainel, flagDoPainel } from "@/lib/manutencao";
import { atualizarSessao } from "@/lib/supabase/sessao-proxy";
import { rotaPublica } from "@/lib/rotas";

// Telas de prévia (dados fictícios): não passam pela guarda de sessão e só existem em dev ou com PREVIEW_UI=1.
const PREVIA_LIGADA = process.env.NODE_ENV === "development" || process.env.PREVIEW_UI === "1";
const ROTAS_PREVIA = ["/catalogo", "/agenda-previa", "/eventos-previa", "/eventos-topo-previa", "/temas-previa", "/temas-post-previa", "/aniversarios-previa"];

function ehPrevia(caminho: string): boolean {
  return PREVIA_LIGADA && ROTAS_PREVIA.some((r) => caminho === r || caminho.startsWith(r + "/"));
}

// Modo manutenção: todo o site mostra a tela animada, com status 503, quando (a) MANUTENCAO=1 (variável de servidor na
// Vercel, chave de emergência) ou (b) o administrador ligou em Administração > Manutenção (flag no banco, lib/manutencao.ts).
const MANUTENCAO_AMBIENTE = process.env.MANUTENCAO === "1";

export async function proxy(request: NextRequest) {
  const caminhoAtual = request.nextUrl.pathname;
  const porPainel = MANUTENCAO_AMBIENTE ? false : await flagDoPainel();
  // Ligada pelo painel, o administrador ainda alcança login, 2FA e a própria página para desligar.
  if (MANUTENCAO_AMBIENTE || (porPainel && !abertaNoPainel(caminhoAtual))) {
    const c = caminhoAtual;
    const cab = { "Cache-Control": "no-store", "Retry-After": "300" };
    if (c === "/api/status") return NextResponse.json({ manutencao: true }, { status: 503, headers: cab });
    const url = request.nextUrl.clone();
    url.pathname = "/manutencao";
    url.search = "";
    // Mesma CSP com nonce do resto do site (a tela tem um jogo em script). Sem sessão e sem consulta ao banco.
    const nonce = gerarNonce();
    const csp = montarCsp(nonce, process.env.NODE_ENV === "development");
    const cabecalhos = new Headers(request.headers);
    cabecalhos.set("x-nonce", nonce);
    cabecalhos.set("Content-Security-Policy", csp);
    return NextResponse.rewrite(url, { status: 503, headers: { ...cab, "Content-Security-Policy": csp }, request: { headers: cabecalhos } });
  }
  const nonce = gerarNonce();
  const emMoldura = PREVIA_LIGADA && (caminhoAtual === "/temas-previa/painel");
  const csp = montarCsp(nonce, process.env.NODE_ENV === "development", emMoldura);

  const cabecalhos = new Headers(request.headers);
  cabecalhos.set("x-nonce", nonce);
  cabecalhos.set("Content-Security-Policy", csp);

  const caminho = request.nextUrl.pathname;
  const sessao = await atualizarSessao(request, cabecalhos);
  let resposta = sessao.resposta;

  // Guarda otimista: sem sessão, só as rotas públicas (e a prévia, quando ligada). O banco continua sendo a barreira.
  if (!sessao.usuarioId && !rotaPublica(caminho) && !ehPrevia(caminho)) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/entrar";
    destino.search = "";
    if (request.method === "GET" && caminho !== "/") destino.searchParams.set("proxima", caminho + request.nextUrl.search);
    resposta = NextResponse.redirect(destino);
  }

  resposta.headers.set("Content-Security-Policy", csp);
  // /avatar/<usuario> define o próprio cache (privado e curto); tudo o mais nunca é guardado.
  if (!caminho.startsWith("/avatar/")) resposta.headers.set("Cache-Control", "private, no-store");
  return resposta;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
