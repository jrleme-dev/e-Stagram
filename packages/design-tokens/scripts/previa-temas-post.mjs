// Gera dist/previa-temas-post.html: os 10 temas de post, em claro e escuro, com post de texto e post com imagem, para o dono
// aprovar o visual (ticket 68a). Usa só os tokens e o catálogo; as cores da arte vêm de arte-temas-post.mjs.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tokens as t } from "./lib.mjs";
import { motivo, nosParaSvg } from "./arte-temas-post.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const saida = join(aqui, "..", "dist");
mkdirSync(saida, { recursive: true });
export const catalogo = JSON.parse(readFileSync(join(aqui, "..", "temas-post.json"), "utf8"));

const NOMES = { "bg.canvas": "--bg-canvas", "bg.surface": "--bg-surface", "bg.raised": "--bg-raised", "text.primary": "--text-primary", "text.secondary": "--text-secondary", "text.muted": "--text-muted", "border.subtle": "--border-subtle", "border.control": "--border-control", "action.link": "--action-link", "action.primary": "--action-primary", "action.onPrimary": "--action-on-primary", "selection": "--selection", "focus.ring": "--focus-ring" };
const vars = (tema) => Object.entries(NOMES).map(([k, v]) => `${v}:${t.color[k][tema]}`).join(";");

const TEXTOS = {
  academia: "Treino de pernas feito! Quem vem amanhã às 6h?",
  corrida: "5 km antes do expediente. Quem topa a corrida de sábado?",
  natacao: "Primeira aula na piscina do clube. Já valeu o mergulho!",
  churrasco: "Churrasco de sexta no quintal. Levem o que quiser beber!",
  carnaval: "Bloquinho da firma está confirmado. Fantasia é obrigatória!",
  futebol: "Pelada de quinta, 19h. Faltam dois para fechar os times.",
  aniversario: "Hoje é o aniversário da Marina! Bolo às 15h na copa.",
  viagem: "Embarcando para o encontro regional. Boa viagem a todos!",
  cafe: "Café novo na copa do 2º andar. Aprovado por unanimidade.",
  musica: "Playlist da sexta aberta para sugestões. Mandem as suas!",
};

function cartao(tema, th, comImagem) {
  const mv = nosParaSvg(motivo(th.id));
  const icone = nosParaSvg(motivo(th.id), false);
  return `<article class="post" data-tema="${th.id}" style="--tp:${th.cor[tema]}">
  <div class="in">
    <div class="topo">
      <div class="quem"><header><b>Marina Lopes</b> <span class="mut">@marina · 5 min</span></header>
      <span class="selo"><svg viewBox="0 0 100 100" aria-hidden="true">${icone}</svg>${th.nome}</span></div>
      <div class="motivo" aria-hidden="true"><svg viewBox="0 0 100 100">${mv}</svg></div>
    </div>
    <p>${TEXTOS[th.id]}</p>
    ${comImagem ? `<div class="img" role="img" aria-label="Imagem de exemplo"></div>` : ""}
    <div class="acoes"><span>♡ 12</span><span>💬 3</span></div>
  </div>
</article>`;
}

const blocos = catalogo.temas.map((th) => `<h2>${th.nome}<small>cor do tema: claro ${th.cor.light} · escuro ${th.cor.dark}</small></h2>
<div class="par">
${["light", "dark"].map((m) => `<section class="painel ${m}" style="${vars(m)}" aria-label="${th.nome}, ${m === "light" ? "claro" : "escuro"}">${cartao(m, th, false)}${cartao(m, th, true)}</section>`).join("\n")}
</div>`).join("\n");

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia dos temas de post — e-Stagram</title>
<style>
body{margin:0;padding:24px;font-family:${t.font.family};background:#e9eaf0;color:#17192B}
h1{font-size:22px;margin:0 0 4px}.sub{margin:0 0 24px;color:#505A70;max-width:75ch}
h2{font-size:18px;margin:32px 0 10px}h2 small{display:block;font-size:13px;font-weight:400;color:#505A70;margin-top:2px}
.par{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.painel{background:var(--bg-canvas);color:var(--text-primary);border-radius:16px;padding:16px;display:grid;gap:12px;border:1px solid var(--border-subtle);font-size:15px;align-content:start}
.post{position:relative;overflow:hidden;background:color-mix(in srgb,var(--tp) 6%,var(--bg-surface));border-radius:16px;border:1px solid color-mix(in srgb,var(--tp) 45%,var(--border-subtle))}
.post::before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,var(--tp),color-mix(in srgb,var(--tp) 35%,var(--bg-surface)))}
.in{position:relative;padding:14px 14px 12px;display:grid;gap:8px}
.topo{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.quem{display:grid;gap:8px}
.in p{margin:0}.mut{color:var(--text-muted);font-size:13px}
.selo{justify-self:start;display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px 3px 6px;font-size:13px;font-weight:700;color:var(--tp);background:color-mix(in srgb,var(--tp) 14%,var(--bg-surface));border:1px solid color-mix(in srgb,var(--tp) 40%,var(--bg-surface))}
.selo svg{width:20px;height:20px}
.motivo{flex:none;width:76px;height:76px;margin:-2px -2px 0 0;pointer-events:none}
.motivo svg{width:100%;height:100%;overflow:visible}
.img{height:120px;border-radius:12px;background:var(--selection);border:1px solid var(--border-subtle)}
.acoes{display:flex;gap:16px;color:var(--text-secondary);font-size:14px}
@keyframes tp-subir{0%{transform:translateY(8px);opacity:0}25%{opacity:1}100%{transform:translateY(-14px);opacity:0}}
@keyframes tp-cair{0%{transform:translateY(-6px) rotate(0);opacity:0}20%{opacity:1}100%{transform:translateY(34px) rotate(160deg);opacity:0}}
@keyframes tp-flutuar{0%,100%{transform:translateY(3px)}50%{transform:translateY(-5px)}}
@keyframes tp-quicar{0%,100%{transform:translateY(8px)}50%{transform:translateY(-14px)}}
@keyframes tp-ondular{0%,100%{transform:translateX(-5px)}50%{transform:translateX(5px)}}
@keyframes tp-erguer{0%,100%{transform:translateY(6px)}50%{transform:translateY(-8px)}}
@keyframes tp-cruzar{0%,100%{transform:translate(-8px,6px) rotate(-3deg)}50%{transform:translate(8px,-6px) rotate(3deg)}}
.motivo [class^="tp-"]{transform-box:fill-box;transform-origin:center;animation-duration:2.6s;animation-iteration-count:infinite;animation-timing-function:ease-in-out}
.tp-subir{animation-name:tp-subir!important;animation-duration:2.4s!important}
.tp-cair{animation-name:tp-cair!important;animation-duration:3s!important}
.tp-flutuar{animation-name:tp-flutuar!important;animation-duration:3.2s!important}
.tp-quicar{animation-name:tp-quicar!important;animation-duration:1.2s!important}
.tp-ondular{animation-name:tp-ondular!important;animation-duration:2.8s!important}
.tp-erguer{animation-name:tp-erguer!important;animation-duration:1.8s!important}
.tp-cruzar{animation-name:tp-cruzar!important;animation-duration:3.6s!important}
@media (prefers-reduced-motion:reduce){.motivo [class^="tp-"]{animation:none!important}}
</style></head><body>
<h1>Prévia dos temas de post</h1>
<p class="sub">Cada tema aparece em claro (esquerda) e escuro (direita), num post só de texto e num post com imagem. O motivo animado fica no canto superior do cartão, em cor cheia, sem ficar atrás do texto nem da imagem; o cartão ganha um fundo levemente tingido com a cor do tema, um filete de 4 px e a moldura na mesma cor; o selo sempre traz o nome do tema em texto. Com “reduzir movimento” ligado no sistema, o motivo fica parado.</p>
${blocos}
</body></html>`;
writeFileSync(join(saida, "previa-temas-post.html"), html);
console.log("previa: dist/previa-temas-post.html gerada");
