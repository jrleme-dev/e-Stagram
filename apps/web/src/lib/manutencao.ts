// Estado de manutenção do site. Duas fontes (qualquer uma liga):
//  1) variável de ambiente MANUTENCAO=1 na Vercel: chave de emergência, vale mesmo com o banco fora do ar (ver docs/MANUTENCAO.md);
//  2) flag do painel (Administração > Manutenção), guardada no banco e lida por public.status_manutencao().
// O proxy roda a cada requisição, então a flag é lida com cache curto por instância e, se o banco não responder, o site
// segue como estava (falha aberta): a manutenção nunca derruba o site por causa de uma leitura que falhou.

export const CACHE_MS = 5000;
export const CACHE_FALHA_MS = 2000;
export const LIMITE_LEITURA_MS = 1500;

// Páginas que continuam abertas quando a manutenção foi ligada pelo PAINEL, para o administrador conseguir entrar
// (login e 2FA) e desligar. Com a variável de ambiente ligada nada fica aberto.
const ABERTAS_NO_PAINEL = new Set(["/admin/manutencao", "/entrar", "/2fa", "/2fa/configurar"]);

export function abertaNoPainel(caminho: string): boolean {
  return ABERTAS_NO_PAINEL.has(caminho);
}

export type Buscar = (url: string, init: RequestInit) => Promise<Response>;

export type Leitor = () => Promise<boolean>;

// Leitor com cache e uma única consulta em andamento por vez. `agora`, `buscar` e os tempos são injetáveis (testes).
export function criarLeitor(opcoes: {
  url: string;
  chave: string;
  buscar?: Buscar;
  agora?: () => number;
  cacheMs?: number;
  cacheFalhaMs?: number;
  limiteMs?: number;
}): Leitor {
  const buscar: Buscar = opcoes.buscar ?? ((u, i) => fetch(u, i));
  const agora = opcoes.agora ?? Date.now;
  const cacheMs = opcoes.cacheMs ?? CACHE_MS;
  const cacheFalhaMs = opcoes.cacheFalhaMs ?? CACHE_FALHA_MS;
  const limiteMs = opcoes.limiteMs ?? LIMITE_LEITURA_MS;
  let ultimo: { ligada: boolean; ate: number } | null = null;
  let emVoo: Promise<boolean> | null = null;

  async function consultar(): Promise<boolean> {
    try {
      const r = await buscar(`${opcoes.url}/rest/v1/rpc/status_manutencao`, {
        method: "POST",
        headers: { apikey: opcoes.chave, "Content-Type": "application/json" },
        body: "{}",
        cache: "no-store",
        signal: AbortSignal.timeout(limiteMs),
      });
      if (!r.ok) throw new Error("status");
      const valor: unknown = await r.json();
      if (typeof valor !== "boolean") throw new Error("formato");
      ultimo = { ligada: valor, ate: agora() + cacheMs };
      return valor;
    } catch {
      // Falha aberta: mantém o último valor conhecido (ou desligada) e tenta de novo em instantes.
      const anterior = ultimo?.ligada ?? false;
      ultimo = { ligada: anterior, ate: agora() + cacheFalhaMs };
      return anterior;
    }
  }

  return async () => {
    if (ultimo && ultimo.ate > agora()) return ultimo.ligada;
    emVoo ??= consultar().finally(() => {
      emVoo = null;
    });
    return emVoo;
  };
}

let padrao: Leitor | null = null;

// Leitor do projeto (URL e chave PUBLICÁVEL do ambiente; nunca service_role). Sem configuração, considera desligada.
export function flagDoPainel(): Promise<boolean> {
  if (!padrao) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !chave) return Promise.resolve(false);
    padrao = criarLeitor({ url, chave });
  }
  return padrao();
}
