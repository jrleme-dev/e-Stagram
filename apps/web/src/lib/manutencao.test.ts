import test from "node:test";
import assert from "node:assert/strict";
import { abertaNoPainel, criarLeitor, type Buscar } from "./manutencao.ts";

const resposta = (corpo: unknown, ok = true) => ({ ok, json: async () => corpo }) as unknown as Response;

function leitor(buscar: Buscar, relogio: { t: number }) {
  return criarLeitor({ url: "https://x.supabase.co", chave: "sb_publishable_teste", buscar, agora: () => relogio.t, cacheMs: 5000, cacheFalhaMs: 2000 });
}

test("consulta a função pública com a chave publicável, sem corpo sensível", async () => {
  let visto: { url: string; init: RequestInit } | null = null;
  const ler = leitor(async (url, init) => { visto = { url, init }; return resposta(true); }, { t: 0 });
  assert.equal(await ler(), true);
  assert.equal(visto!.url, "https://x.supabase.co/rest/v1/rpc/status_manutencao");
  assert.equal(visto!.init.method, "POST");
  assert.equal(visto!.init.body, "{}");
  assert.deepEqual(visto!.init.headers, { apikey: "sb_publishable_teste", "Content-Type": "application/json" });
  assert.equal(visto!.init.cache, "no-store");
});

test("usa o cache dentro do prazo e consulta de novo depois dele", async () => {
  const rel = { t: 1000 };
  let chamadas = 0;
  let valor = false;
  const ler = leitor(async () => { chamadas++; return resposta(valor); }, rel);
  assert.equal(await ler(), false);
  valor = true;
  rel.t += 4999;
  assert.equal(await ler(), false, "ainda no cache");
  assert.equal(chamadas, 1);
  rel.t += 2;
  assert.equal(await ler(), true, "cache vencido");
  assert.equal(chamadas, 2);
});

test("várias requisições ao mesmo tempo geram uma só consulta", async () => {
  let chamadas = 0;
  const ler = leitor(async () => { chamadas++; await new Promise((r) => setTimeout(r, 10)); return resposta(true); }, { t: 0 });
  const todos = await Promise.all([ler(), ler(), ler(), ler()]);
  assert.deepEqual(todos, [true, true, true, true]);
  assert.equal(chamadas, 1);
});

test("falha aberta: erro de rede, HTTP ruim ou resposta estranha mantêm o último valor (ou desligada)", async () => {
  const rel = { t: 0 };
  let modo: "ok" | "rede" | "http" | "formato" = "rede";
  const ler = leitor(async () => {
    if (modo === "rede") throw new Error("rede");
    if (modo === "http") return resposta(null, false);
    if (modo === "formato") return resposta({ ligada: true });
    return resposta(true);
  }, rel);
  assert.equal(await ler(), false, "sem valor conhecido: desligada");
  modo = "ok";
  rel.t += 2001;
  assert.equal(await ler(), true);
  for (const m of ["rede", "http", "formato"] as const) {
    modo = m;
    rel.t += 5001;
    assert.equal(await ler(), true, `mantém ligada após falha (${m})`);
  }
});

test("depois de uma falha, tenta de novo logo (cache curto)", async () => {
  const rel = { t: 0 };
  let chamadas = 0;
  let falhar = true;
  const ler = leitor(async () => { chamadas++; if (falhar) throw new Error("x"); return resposta(true); }, rel);
  assert.equal(await ler(), false);
  falhar = false;
  rel.t += 1999;
  assert.equal(await ler(), false);
  rel.t += 2;
  assert.equal(await ler(), true);
  assert.equal(chamadas, 2);
});

test("com a manutenção ligada pelo painel só ficam abertas as páginas do administrador entrar e desligar", () => {
  for (const c of ["/admin/manutencao", "/entrar", "/2fa", "/2fa/configurar"]) assert.equal(abertaNoPainel(c), true, c);
  for (const c of ["/", "/feed", "/admin", "/admin/membros", "/admin/manutencao/x", "/api/status", "/convite/abc", "/u/ana"]) assert.equal(abertaNoPainel(c), false, c);
});
