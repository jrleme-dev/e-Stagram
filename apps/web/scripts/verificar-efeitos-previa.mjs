// Verificação no navegador (Chromium) das 1.440 combinações do 51e contra a prévia local /temas-previa/painel.
// Uso: PREVIEW_UI=1 npm run dev -- -p 3111 (com NEXT_PUBLIC_SUPABASE_* fictícias) e depois
//   node scripts/verificar-efeitos-previa.mjs http://localhost:3111 [caminho-do-chrome]
// Só lê a prévia (dados fictícios); nada é gravado. Compara o DOM renderizado com o modelo de src/lib/festivos-efeitos.ts.
import { chromium } from "playwright";
import { atributosVisuais, partesVisiveis } from "../src/lib/festivos-efeitos.ts";

const base = process.argv[2] ?? "http://localhost:3111";
const chrome = process.argv[3];
const IDS = ["natal", "anoNovo", "pascoa", "maes", "pais", "criancas", "trabalhador", "junina"];
const TELAS = ["feed", "login"];
const BOTOES = ["ativo", "desabilitado", "carregando", "confirmacao", "destrutivo"];

const b = await chromium.launch(chrome ? { executablePath: chrome } : {});
let casos = 0, falhas = 0, asserts = 0;
const falha = (msg) => { falhas++; if (falhas <= 15) console.log("FALHA:", msg); };

for (const tela of TELAS) for (const botao of BOTOES) {
  const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  await p.goto(`${base}/temas-previa/painel?tela=${tela}&botao=${botao}&tema=natal&quieto=1`);
  await p.waitForSelector("header[data-ui=topo]");
  await p.waitForTimeout(800);
  for (const paleta of [null, ...IDS]) for (const modo of ["light", "dark"]) for (const deco of [false, true]) for (const etapa of ["1", "2"]) for (const quieto of [false, true]) {
    const esperado = partesVisiveis(atributosVisuais({ paleta, temaLigado: true, efeitosLigados: deco, etapa, quieto }), tela, botao);
    const lido = await p.evaluate(({ paleta, modo, deco, etapa, quieto }) => {
      const r = document.documentElement;
      r.dataset.theme = modo;
      if (paleta) r.dataset.festivo = paleta; else delete r.dataset.festivo;
      if (paleta && deco) r.dataset.efeitos = etapa; else delete r.dataset.efeitos;
      if (quieto) r.dataset.quieto = ""; else delete r.dataset.quieto;
      const vis = (el) => !!el && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";
      const topo = document.querySelector("[data-ui=topo]");
      const destaque = document.querySelector("[data-destaque]");
      const orn = document.querySelector(".ornamento-festivo");
      const pseudo = (el, q) => (el ? getComputedStyle(el, q) : null);
      const topoAfter = pseudo(topo, "::after");
      const motivo = pseudo(destaque, "::after");
      const faixa = pseudo(topo, "::before");
      return {
        enfeite: [...document.querySelectorAll(".enfeite-botao")].filter(vis).length,
        enfeitesNoDom: document.querySelectorAll(".enfeite-botao").length,
        filete: topoAfter?.content === '""' && topoAfter.height === "2px",
        motivo: !!destaque && motivo.content === '""' && Number(motivo.opacity) > 0,
        faixa: faixa?.backgroundImage?.includes("url("),
        brilho: !!orn && getComputedStyle(orn).display !== "none" && getComputedStyle(orn).animationName === "brilho-festivo",
        cores: r.dataset.festivo !== undefined,
      };
    }, { paleta, modo, deco, etapa, quieto });
    casos++;
    const tag = `${tela}/${botao}/${paleta ?? "padrao"}/${modo}/deco=${deco}/etapa=${etapa}/quieto=${quieto}`;
    const confere = (nome, ok) => { asserts++; if (!ok) falha(`${tag}: ${nome}`); };
    // Enfeite: no máximo um por tela; só no botão ativo (os outros estados o escondem por CSS).
    confere("no máximo um enfeite no DOM", lido.enfeitesNoDom <= 1);
    confere("enfeite visível", lido.enfeite === (tela === "login" || botao !== "destrutivo" ? (esperado.enfeite ? 1 : 0) : 0));
    if (tela === "feed") {
      confere("filete do topo", lido.filete === esperado.filete);
      confere("motivo do cartão", lido.motivo === esperado.motivo);
    }
    confere("faixa superior", (tela === "feed" ? !!lido.faixa : true) === (tela === "feed" ? esperado.faixa : true));
    confere("brilho do ornamento", lido.brilho === (esperado.brilho && lido.cores));
  }
  await p.close();
}

// Geometria: ligar/desligar só a decoração não pode mexer em botão, título, campo, topo e barra.
const g = await b.newPage({ viewport: { width: 390, height: 800 } });
await g.goto(`${base}/temas-previa/painel?tela=feed&botao=ativo&tema=natal&quieto=1`);
await g.waitForSelector("header[data-ui=topo]");
await g.waitForTimeout(800);
const retangulos = (deco) => g.evaluate((deco) => {
  const r = document.documentElement;
  if (deco) r.dataset.efeitos = "2"; else delete r.dataset.efeitos;
  const q = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return [x.x, x.y, x.width, x.height].map((n) => Math.round(n * 100) / 100); };
  return { botao: q("main button"), h1: q("main h1"), campo: q("main input"), topo: q("[data-ui=topo]"), barra: q("[data-ui=barra-inferior]"), destaque: q("[data-destaque]"), cartao: q("[data-filete]") };
}, deco);
const sem = await retangulos(false), com = await retangulos(true);
for (const k of Object.keys(sem)) { asserts++; casos += 0; if (JSON.stringify(sem[k]) !== JSON.stringify(com[k])) falha(`geometria ${k}: ${JSON.stringify(sem[k])} -> ${JSON.stringify(com[k])}`); }

await b.close();
console.log(`51e navegador: ${casos} combinações, ${asserts} asserções, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
