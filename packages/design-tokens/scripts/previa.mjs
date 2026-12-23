// Gera dist/previa-festivos.html: todos os temas festivos, em claro e escuro, ao lado do tema padrão, para o dono aprovar as cores (ticket 51a).
// Usa só os tokens e as paletas (nenhuma cor escrita à mão aqui, exceto o texto de exemplo).
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tokens as t } from "./lib.mjs";
import { festivos, janela } from "./calendario.mjs";

const saida = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
mkdirSync(saida, { recursive: true });

const NOMES = { "bg.canvas": "--bg-canvas", "bg.surface": "--bg-surface", "bg.raised": "--bg-raised", "text.primary": "--text-primary", "text.secondary": "--text-secondary", "text.muted": "--text-muted", "border.subtle": "--border-subtle", "border.control": "--border-control", "action.primary": "--action-primary", "action.onPrimary": "--action-on-primary", "action.link": "--action-link", "focus.ring": "--focus-ring", "accent.destaque": "--accent-destaque", "status.error": "--status-error", "status.success": "--status-success", "selection": "--selection" };
function vars(tema, pal) {
  const o = {};
  for (const k of Object.keys(NOMES)) o[k] = pal?.[tema]?.[k] ?? t.color[k][tema];
  const marca = pal?.[tema]?.["brand.gradient"] ?? t.brand.gradient;
  const borda = pal?.[tema]?.borderGradient ?? t.borderGradient[tema];
  return Object.entries(o).map(([k, v]) => `${NOMES[k]}:${v}`).join(";") + `;--brand-gradient:linear-gradient(135deg,${marca.join(",")});--border-gradient:linear-gradient(135deg,${borda.join(",")})`;
}
const dm = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
function quando(d) {
  const [i, f] = janela(d, 2026);
  const nomes = { pascoa: "sábado a segunda (2026: 04–06/04)", maes: "sexta a domingo (2026: 08–10/05)", pais: "sexta a domingo (2026: 07–09/08)" };
  return nomes[d.id] ?? (i === f ? dm(i) : `${dm(i)} a ${dm(f)}`);
}

function painel(titulo, tema, pal, d) {
  const saud = d && d.banner ? `<div class="banner"><span>${d.emoji}</span><strong>${d.saudacao}</strong><button class="x" aria-label="Dispensar">×</button></div>` : "";
  const emoji = d ? `<span class="emoji">${d.emoji}</span>` : "";
  return `<section class="painel ${tema}" style="${vars(tema, pal)}" aria-label="${titulo}, ${tema === "light" ? "claro" : "escuro"}">
  <div class="topo"><span class="logo">e-Stagram</span>${emoji}<span class="sino">🔔<i class="badge">3</i></span></div>
  <nav class="abas"><a class="ativa">Geral</a><a>Seguindo</a><a>Agenda</a></nav>
  ${saud}
  <article class="post"><div class="in"><b>Marina Lopes</b> <span class="mut">@marina · 5 min</span><p>Bom dia, time! O café da manhã de hoje é no <a href="#">refeitório do 2º andar</a>.</p><div class="acoes"><span class="mut">♥ 12</span><span class="mut">💬 3</span></div></div></article>
  <div class="sel">Mensagem selecionada na conversa</div>
  <div class="botoes"><button class="prim">Publicar</button><button class="sec">Cancelar</button><button class="erro">Excluir</button></div>
</section>`;
}

const cartoes = [{ id: null, nome: "Tema padrão (sem festa)", janela: "todos os outros dias" }, ...festivos.datas.map((d) => ({ id: d.id, nome: `${d.emoji} ${d.nome}`, janela: quando(d), d, pal: festivos.paletas[d.id] }))];
const blocos = cartoes.map((c) => `<h2>${c.nome}<small>${c.janela}${c.d && !c.d.banner ? " · sem banner" : ""}${c.d?.saudacao ? ` · “${c.d.saudacao}”` : ""}</small></h2>
<div class="par">${painel(c.nome, "light", c.pal, c.d)}${painel(c.nome, "dark", c.pal, c.d)}</div>`).join("\n");

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia dos temas festivos — e-Stagram</title><meta name="claude:search" content="Prévia de cores de temas de datas festivas de uma rede social fechada: Natal, Ano Novo, Páscoa, Dia das Mães, Dia dos Pais, Dia das Crianças, Dia do Trabalhador e Festa Junina, em modo claro e escuro, com um painel de exemplo em cada tema.">
<style>
body{margin:0;padding:24px;font-family:${t.font.family};background:#e9eaf0;color:#17192B}
h1{font-size:22px;margin:0 0 4px}.sub{margin:0 0 24px;color:#505A70;max-width:70ch}
h2{font-size:18px;margin:32px 0 10px}h2 small{display:block;font-size:13px;font-weight:400;color:#505A70;margin-top:2px}
.par{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.painel{background:var(--bg-canvas);color:var(--text-primary);border-radius:16px;padding:16px;display:grid;gap:12px;border:1px solid var(--border-subtle);font-size:15px}
.topo{display:flex;align-items:center;gap:8px}.logo{font-weight:800;font-size:22px;background:var(--brand-gradient);-webkit-background-clip:text;background-clip:text;color:transparent}
.emoji{font-size:20px}.sino{margin-left:auto;position:relative;font-size:18px}.badge{position:absolute;top:-6px;right:-10px;background:var(--accent-destaque);color:var(--bg-canvas);font-style:normal;font-size:11px;font-weight:700;border-radius:99px;padding:1px 6px}
.abas{display:flex;gap:16px;border-bottom:1px solid var(--border-subtle)}.abas a{padding:8px 0;color:var(--text-secondary)}.abas a.ativa{color:var(--accent-destaque);font-weight:700;border-bottom:3px solid var(--accent-destaque)}
.banner{display:flex;align-items:center;gap:10px;background:var(--selection);border-radius:12px;padding:10px 12px;border:1px solid var(--border-subtle)}.banner strong{flex:1}.x{background:none;border:0;color:var(--text-secondary);font-size:20px}
.post{background:var(--border-gradient);border-radius:16px;padding:2px}.post .in{background:var(--bg-surface);border-radius:14px;padding:12px}.post p{margin:6px 0}.mut{color:var(--text-muted);font-size:13px}.acoes{display:flex;gap:16px}
a{color:var(--action-link)}.sel{background:var(--selection);border-radius:12px;padding:10px 12px;color:var(--text-primary)}
.botoes{display:flex;gap:8px;flex-wrap:wrap}.botoes button{border-radius:10px;padding:9px 14px;font:inherit;font-weight:650;cursor:default}
.prim{background:var(--action-primary);color:var(--action-on-primary);border:0}.sec{background:transparent;color:var(--text-primary);border:1px solid var(--border-control)}.erro{background:transparent;color:var(--status-error);border:1px solid var(--status-error)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style></head><body>
<h1>Prévia dos temas festivos</h1>
<p class="sub">Cada data aparece em claro (esquerda) e escuro (direita), com o logotipo, o aviso de saudação, a aba ativa e o selo em destaque, um post com borda em degradê e link, uma linha selecionada e os botões. O botão principal, o “Excluir” e as cores de erro e sucesso são sempre os mesmos. Todas as combinações passam nos testes de contraste.</p>
${blocos}
</body></html>`;
writeFileSync(join(saida, "previa-festivos.html"), html);
console.log("previa: dist/previa-festivos.html gerada");
