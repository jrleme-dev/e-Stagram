// Arte dos temas festivos (ornamento ao lado do logotipo e ilustração da faixa), portada do protótipo aprovado
// (e-Stagram_Festivos.html, 23/12/2026). Fonte canônica: web e Android são GERADOS daqui (build.mjs).
// Nós: g (tx, ty, s, r=[graus,cx,cy], anim, delay, c), path, circle, ellipse, rect. Cores das artes são ilustrativas
// (não são tokens semânticos) e ficam só aqui.
import { festivos } from "./calendario.mjs";

const ESTRELA = { k: "path", d: "M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2Z", fill: "#ffda7a" };
const C = (cx, cy, r, fill) => ({ k: "circle", cx, cy, r, fill });

/** Ornamento (viewBox 0 0 100 100) do índice do protótipo (1 = Natal ... 8 = Junina). */
export function ornamento(i) {
  switch (i) {
    case 1:
      return [
        { k: "path", d: "M50 8 9 92H91Z", fill: "#267865" },
        { k: "path", d: "M50 8 16 69H84Z", fill: "#42ac84" },
        { k: "path", d: "M50 8 24 48H76Z", fill: "#7ad7a6" },
        { k: "path", d: "M50 0 54 9 64 10 56 17 58 27 50 21 42 27 44 17 36 10 46 9Z", fill: "#ffe08a" },
        C(48, 34, 4, "#ff786f"), C(61, 57, 5, "#ff786f"), C(33, 76, 5, "#ff786f"),
        C(40, 54, 4, "#fee196"), C(67, 79, 4, "#fee196"),
      ];
    case 2: {
      const raios = Array.from({ length: 16 }, (_, j) => ({
        k: "g", r: [22.5 * j, 50, 50],
        c: [{ k: "path", d: `M50 32V${j % 2 ? 15 : 6}`, fill: "none", stroke: j % 2 ? "#f9bc67" : "#b1a4ff", w: 5, cap: "round" }],
      }));
      return [...raios, { k: "g", tx: 50, ty: 50, c: [ESTRELA] }];
    }
    case 3:
      return [
        { k: "path", d: "M50 5C18 5-13 94 50 94S82 5 50 5", fill: "#c9a3ff" },
        { k: "path", d: "M19 45 33 55 50 44 67 55 81 45M21 72H79", fill: "none", stroke: "#fff0ba", w: 9 },
        C(50, 27, 6, "#ff8fc2"),
      ];
    case 4:
      return [
        { k: "path", d: "M48 93Q11 91 9 58Q34 58 48 81V44H53V79Q70 57 92 58Q86 91 48 93", fill: "#70c898" },
        { k: "path", d: "M16 11 36 24 50 4 65 24 84 11Q85 60 50 62Q15 60 16 11", fill: "#ff7d9f" },
        { k: "path", d: "M16 11Q45 22 61 60Q13 68 16 11", fill: "#ffc1ca" },
      ];
    case 5:
      return [
        { k: "path", d: "M27 8H73L61 33H39ZM39 38H61L73 76 50 96 27 76Z", fill: "#8fd7fc" },
        { k: "path", d: "M35 57 60 44M31 78 66 59", fill: "none", stroke: "#3f82de", w: 9 },
      ];
    case 6:
      return [
        { k: "path", d: "M50 63Q37 75 53 81T50 98", fill: "none", stroke: "#ffe4ba", w: 3 },
        { k: "ellipse", cx: 50, cy: 36, rx: 29, ry: 33, fill: "#ff726d" },
        { k: "path", d: "M50 63 43 75H57Z", fill: "#ff726d" },
        { k: "path", d: "M32 31Q33 22 42 17", fill: "none", stroke: "#ffd8cd", w: 6, cap: "round" },
      ];
    case 7:
      return [
        { k: "rect", x: 7, y: 28, w: 86, h: 59, rx: 11, fill: "#70c9ea" },
        { k: "path", d: "M34 28V16H66V28M8 53H92", fill: "none", stroke: "#d5edff", w: 8 },
        { k: "rect", x: 43, y: 45, w: 14, h: 18, rx: 2, fill: "#346e91" },
      ];
    case 8:
      return [
        { k: "path", d: "M50 4 90 39 62 77H38L10 39Z", fill: "#ffc44a" },
        { k: "path", d: "M50 4 65 39 55 77H45L35 39Z", fill: "#ff725c" },
        { k: "path", d: "M40 82V94M50 82V99M60 82V94", fill: "none", stroke: "#ffbd66", w: 5 },
      ];
    default:
      throw new Error(`ornamento ${i}`);
  }
}

/** Ilustração da faixa (viewBox 0 0 360 200). Só as datas com faixa (1 a 6). */
export function faixa(i, cor) {
  const nos = [
    { k: "circle", cx: 204, cy: 120, r: 114, fill: cor, o: 0.1 },
    { k: "circle", cx: 204, cy: 120, r: 97, fill: "none", stroke: cor, o: 0.32, w: 1 },
  ];
  for (let j = 0; j < 27; j++) {
    nos.push({ k: "g", tx: 12 + ((j * 71) % 336), ty: 18 + ((j * 43) % 162), s: j % 4 === 0 ? 0.84 : 0.23,
      c: [{ k: "g", anim: "spark", delay: j * 31, c: [ESTRELA] }] });
  }
  nos.push({ k: "path", d: "M0 200Q99 113 214 164T380 132V200Z", fill: cor, o: 0.14 });
  for (const [x, y, k, r] of [[52, 94, 0.81, -13], [253, 78, 0.94, 13], [112, 14, 1.65, 0]]) {
    nos.push({ k: "g", tx: x, ty: y, s: k, r: [i === 1 ? 0 : r, 50, 50],
      c: [{ k: "g", anim: "float", delay: x, c: ornamento(i) }] });
  }
  if (i === 1) {
    nos.push({ k: "g", tx: 218, ty: 149, c: [
      { k: "rect", x: 0, y: 0, w: 56, h: 43, rx: 4, fill: "#d54c55" },
      { k: "rect", x: -3, y: 0, w: 62, h: 11, rx: 3, fill: "#ff7572" },
      { k: "path", d: "M28 0V43", fill: "none", stroke: "#ffda81", w: 8 },
      { k: "path", d: "M28 0C-10-6 17-32 28 0 36-32 62-6 28 0", fill: "none", stroke: "#ffda81", w: 4 },
    ] });
  }
  return nos;
}


// ---------------------------------------------------------------------------
// Efeitos do ticket 51e: enfeite do botão principal (viewBox 0 0 32 32), motivo do cartão de destaque (traço, 0 0 32 32)
// e faixa superior (ladrilho 0 0 100 10, repetido). Portado do protótipo e-Stagram_51e.html aprovado.
// ---------------------------------------------------------------------------
const E = (cx, cy, rx, ry, fill, extra = {}) => ({ k: "ellipse", cx, cy, rx, ry, fill, ...extra });
const P = (d, o = {}) => ({ k: "path", d, ...o });

/** Enfeite do botão principal por índice (1 = Natal ... 8 = Junina). */
export function botao(i) {
  switch (i) {
    case 1: return [P("M4 23Q4 3 16 6L29 15 21 15 20 23Z", { fill: "#ec4157" }), P("M2 20 22 18 23 25 2 27Z", { fill: "#ffffff" }), C(28, 15, 4, "#ffffff")];
    case 2: return [P("M2 26 12 5 28 25Z", { fill: "#ffd266" }), P("M7 18 19 15M6 24 23 20", { fill: "none", stroke: "#9255cf", w: 4 }), C(12, 5, 4, "#ff7884")];
    case 3: return [
      { k: "g", r: [-15, 8, 14], c: [E(8, 14, 5, 13, "#ffffff", { stroke: "#a257a8", w: 1 })] },
      { k: "g", r: [18, 22, 14], c: [E(22, 14, 5, 13, "#ffffff", { stroke: "#a257a8", w: 1 })] },
      P("M6 6 10 21M25 6 20 21", { fill: "none", stroke: "#fa9cbc", w: 3 }),
    ];
    case 4: return [
      ...Array.from({ length: 6 }, (_, j) => ({ k: "g", r: [j * 60, 16, 16], c: [C(16, 7, 6, "#f977a9")] })),
      C(16, 16, 6, "#ffdf77"),
    ];
    case 5: return [P("M2 4 16 12 30 4V27L16 20 2 27Z", { fill: "#48aae9" }), { k: "rect", x: 12, y: 10, w: 8, h: 12, rx: 3, fill: "#ffce78" }];
    case 6: return [P("M14 20Q23 24 13 31", { fill: "none", stroke: "#d89e49", w: 1 }), E(14, 11, 10, 11, "#ff6256"), P("M8 10Q8 5 13 5", { fill: "none", stroke: "#ffffff", w: 2 })];
    case 7: return [P("M3 22Q4 5 16 5T29 22Z", { fill: "#ffbd3f" }), P("M1 23H31M16 4V17", { fill: "none", stroke: "#f88c18", w: 5 })];
    case 8: return [P("M6 20 10 6H22L26 20Z", { fill: "#edb450" }), { k: "rect", x: 7, y: 15, w: 18, h: 5, rx: 0, fill: "#e35b3c" }, E(16, 22, 16, 4, "#ffd275")];
    default: throw new Error(`botao ${i}`);
  }
}

/** Motivo do cartão de destaque (só traço; cor = destaque do tema, 18% de opacidade). Trabalhador e Junina: sem motivo (Q8). */
export function cartao(i) {
  return {
    1: "M16 1V31M3 8 29 24M3 24 29 8M11 4 16 9 21 4M11 28 16 23 21 28",
    2: "M2 30 9 12 20 23ZM16 2Q23 7 15 12M22 16Q25 10 31 15M24 7 29 2M22 24 30 26",
    3: "M16 2C7 2-4 30 16 30S25 2 16 2ZM6 18 11 14 16 18 21 14 26 18",
    4: "M3 30Q5 6 29 3 27 26 3 30ZM3 30 20 13",
    5: "M3 2H25L18 10 24 24 15 30 7 24 12 10ZM12 10H18",
    6: "M16 23C2 23 2 2 16 2S30 23 16 23ZM16 23Q10 26 18 31",
  }[i] ?? null;
}

/** Faixa superior de 10 px: só Natal (guirlanda), Crianças e Junina (bandeirinhas). Ladrilho de 100 x 10. */
export function tira(i) {
  if (i === 1) return [P("M0 0Q25 13 50 0Q75 13 100 0", { fill: "none", stroke: "#4eaa77", w: 4 }), C(25, 6, 3, "#e54d50"), C(75, 6, 3, "#e9b040")];
  if (i !== 6 && i !== 8) return null;
  return ["#fe8a65", "#efbd3f", "#45bfb2", "#9477e4", "#ea5c8c"].map((cor, j) => ({
    k: "g", tx: j * 20, ty: 0, c: [P(i === 8 ? "M0 0H16L16 10 8 6 0 10Z" : "M0 0H16L8 10Z", { fill: cor })],
  }));
}

/** Tudo por data: { id, indice, ornamento, faixa|null, cor, noite, ouro }. */
export function arteDeTodas() {
  return festivos.datas.map((d) => ({
    id: d.id, indice: d.indiceArte, ornamento: ornamento(d.indiceArte),
    faixa: d.banner ? faixa(d.indiceArte, d.arte.cor) : null,
    botao: botao(d.indiceArte), cartao: cartao(d.indiceArte), tira: tira(d.indiceArte),
    cor: d.arte.cor, noite: d.arte.noite, ouro: d.arte.ouro,
  }));
}

// --- Saídas ---
const a = (n, v) => (v === undefined ? "" : ` ${n}="${v}"`);
export function nosParaSvg(nos) {
  return nos.map((n) => {
    if (n.k === "g") {
      const t = [];
      if (n.tx !== undefined) t.push(`translate(${n.tx} ${n.ty})`);
      if (n.s !== undefined) t.push(`scale(${n.s})`);
      if (n.r) t.push(`rotate(${n.r[0]} ${n.r[1]} ${n.r[2]})`);
      return `<g${t.length ? a("transform", t.join(" ")) : ""}>${nosParaSvg(n.c)}</g>`;
    }
    const cmum = `${a("fill", n.fill)}${a("stroke", n.stroke)}${a("stroke-width", n.w)}${a("stroke-linecap", n.cap)}${a("opacity", n.o)}`;
    if (n.k === "path") return `<path${a("d", n.d)}${cmum}/>`;
    if (n.k === "circle") return `<circle${a("cx", n.cx)}${a("cy", n.cy)}${a("r", n.r)}${cmum}/>`;
    if (n.k === "ellipse") return `<ellipse${a("cx", n.cx)}${a("cy", n.cy)}${a("rx", n.rx)}${a("ry", n.ry)}${cmum}/>`;
    return `<rect${a("x", n.x)}${a("y", n.y)}${a("width", n.w)}${a("height", n.h)}${a("rx", n.rx)}${a("fill", n.fill)}/>`;
  }).join("");
}
