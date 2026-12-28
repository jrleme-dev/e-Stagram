// Arte dos temas de post (ticket 68): um motivo vetorial original por tema, viewBox 0 0 100 100.
// Nós: g (tx, ty, s, r=[graus,cx,cy], anim, delay, c), path, circle, ellipse, rect (mesmo vocabulário da arte festiva).
// Animações permitidas (ANIMACOES): cada uma é um movimento curto e em loop, sem piscar (nada acima de 3 flashes por segundo).
// As cores da arte são ilustrativas e ficam só aqui (não são tokens); a cor do TEMA (selo e moldura) vem de temas-post.json.
export const ANIMACOES = ["subir", "cair", "flutuar", "quicar", "ondular", "erguer", "cruzar"];

const C = (cx, cy, r, fill, o) => ({ k: "circle", cx, cy, r, fill, ...(o ? { o } : {}) });
const P = (d, fill, extra = {}) => ({ k: "path", d, fill, ...extra });
const L = (d, stroke, w = 4, extra = {}) => ({ k: "path", d, fill: "none", stroke, w, cap: "round", ...extra });
const G = (anim, delay, c, extra = {}) => ({ k: "g", anim, delay, c, ...extra });
const CONTORNO = "#2d3142";

export function motivo(id) {
  switch (id) {
    case "academia":
      return [
        G("erguer", 0, [
          { k: "rect", x: 8, y: 46, w: 84, h: 8, rx: 4, fill: "#8b93a8" },
          { k: "rect", x: 12, y: 26, w: 11, h: 48, rx: 4, fill: "#ef4444" },
          { k: "rect", x: 25, y: 33, w: 9, h: 34, rx: 3, fill: "#f87171" },
          { k: "rect", x: 77, y: 26, w: 11, h: 48, rx: 4, fill: "#ef4444" },
          { k: "rect", x: 66, y: 33, w: 9, h: 34, rx: 3, fill: "#f87171" },
          { k: "rect", x: 44, y: 43, w: 12, h: 14, rx: 3, fill: "#5b6275" },
        ]),
        G("subir", 600, [C(30, 22, 3, "#60a5fa"), C(72, 20, 2.5, "#60a5fa")]),
      ];
    case "corrida":
      return [
        G("ondular", 0, [L("M4 40H26", "#7dd3fc", 4), L("M2 52H22", "#38bdf8", 4), L("M6 64H24", "#7dd3fc", 4)]),
        P("M24 62Q22 46 36 44L50 42Q54 52 66 53L86 57Q95 59 95 68V74H24Z", "#2f80ed"),
        P("M24 74H95V80Q95 84 90 84H30Q24 84 24 78Z", "#e5ecfb"),
        L("M40 52 46 58M48 50 54 56", "#e5ecfb", 3),
        P("M36 44Q38 36 46 36L52 36L50 42Z", "#1d5fc4"),
      ];
    case "natacao":
      return [
        G("ondular", 0, [P("M-10 56Q5 46 20 56T50 56T80 56T110 56V100H-10Z", "#38bdf8")]),
        G("ondular", 400, [P("M-10 66Q5 56 20 66T50 66T80 66T110 66V100H-10Z", "#0ea5e9")]),
        G("ondular", 800, [P("M-10 78Q5 68 20 78T50 78T80 78T110 78V100H-10Z", "#0369a1")]),
        G("flutuar", 200, [
          C(50, 34, 12, "#ffd2a8"),
          P("M38 34Q38 20 50 20T62 34Z", "#f43f5e"),
          { k: "rect", x: 41, y: 31, w: 18, h: 7, rx: 3.5, fill: "#0f172a" },
        ]),
      ];
    case "churrasco":
      return [
        L("M12 36H88", "#cbd5e1", 3),
        G("flutuar", 0, [
          { k: "rect", x: 22, y: 28, w: 16, h: 16, rx: 5, fill: "#b4533a" },
          { k: "rect", x: 42, y: 28, w: 16, h: 16, rx: 5, fill: "#c2410c" },
          { k: "rect", x: 62, y: 28, w: 16, h: 16, rx: 5, fill: "#b4533a" },
        ]),
        G("subir", 0, [P("M30 62Q24 52 32 44Q34 52 38 54Q38 46 44 40Q50 52 46 62Z", "#fb923c"), P("M56 62Q52 54 58 48Q60 54 64 55Q66 50 70 46Q74 56 70 62Z", "#fbbf24")]),
        G("subir", 700, [C(40, 36, 2.5, "#fde68a"), C(66, 34, 2, "#fde68a"), C(54, 30, 2, "#fdba74")]),
        P("M14 62H86L78 90H22Z", "#3f4559"),
        L("M24 72H76M26 80H74", "#6b7390", 3),
      ];
    case "carnaval":
      return [
        P("M14 38Q50 20 86 38Q90 62 70 66Q58 68 50 60Q42 68 30 66Q10 62 14 38Z", "#7c3aed"),
        P("M20 40Q50 26 80 40", "#fbbf24", { o: 0.9 }),
        P("M26 44Q36 38 44 46Q36 54 26 44ZM74 44Q64 38 56 46Q64 54 74 44Z", "#fff7d6"),
        L("M20 36 8 18M80 36 92 18", "#f472b6", 3),
        G("cair", 0, [{ k: "rect", x: 18, y: 4, w: 5, h: 8, rx: 1, fill: "#f43f5e" }, { k: "rect", x: 60, y: 2, w: 5, h: 8, rx: 1, fill: "#22d3ee" }]),
        G("cair", 500, [{ k: "rect", x: 40, y: 0, w: 5, h: 8, rx: 1, fill: "#fbbf24" }, { k: "rect", x: 82, y: 6, w: 5, h: 8, rx: 1, fill: "#a3e635" }]),
        G("cair", 1000, [C(30, 6, 3, "#a78bfa"), C(72, 4, 3, "#fb7185")]),
        L("M30 84Q40 74 50 84T70 84", "#f472b6", 3),
      ];
    case "futebol":
      return [
        { k: "ellipse", cx: 50, cy: 90, rx: 28, ry: 5, fill: "#16a34a", o: 0.55 },
        G("quicar", 0, [
          C(50, 52, 24, "#ffffff"),
          { k: "circle", cx: 50, cy: 52, r: 24, fill: "none", stroke: CONTORNO, w: 3 },
          P("M50 40 61 48 57 61H43L39 48Z", CONTORNO),
          L("M50 40V30M61 48 72 44M57 61 64 72M43 61 36 72M39 48 28 44", CONTORNO, 3),
        ]),
      ];
    case "aniversario":
      return [
        G("flutuar", 0, [L("M34 56Q32 74 40 92", "#94a3b8", 2), { k: "ellipse", cx: 34, cy: 36, rx: 16, ry: 20, fill: "#f472b6" }, P("M31 56H37L34 61Z", "#f472b6")]),
        G("flutuar", 500, [L("M62 52Q66 72 56 92", "#94a3b8", 2), { k: "ellipse", cx: 64, cy: 32, rx: 15, ry: 19, fill: "#fbbf24" }, P("M61 51H67L64 56Z", "#fbbf24")]),
        G("flutuar", 1000, [L("M84 62Q82 78 86 92", "#94a3b8", 2), { k: "ellipse", cx: 84, cy: 46, rx: 11, ry: 14, fill: "#38bdf8" }, P("M82 60H86L84 64Z", "#38bdf8")]),
        P("M26 30Q28 22 36 22", "#ffffff", { o: 0.5, stroke: "#ffffff", w: 3, fill: "none" }),
      ];
    case "viagem":
      return [
        { k: "ellipse", cx: 24, cy: 80, rx: 20, ry: 8, fill: "#dbe9ff" },
        { k: "ellipse", cx: 70, cy: 86, rx: 24, ry: 7, fill: "#e8f0ff" },
        { k: "path", d: "M8 70Q40 60 70 40", fill: "none", stroke: "#94a3b8", w: 2.5, cap: "round" },
        G("cruzar", 0, [
          P("M10 56 36 50 50 26H60L55 49 80 45Q92 45 92 52Q92 58 80 58L55 58 60 80H50L36 60 10 62Z", "#2563eb"),
          P("M60 28 55 49 80 45 70 38Z", "#60a5fa", { o: 0.7 }),
        ]),
      ];
    case "cafe":
      return [
        G("subir", 0, [L("M38 36Q32 28 38 20Q44 12 38 6", "#94a3b8", 3.5), L("M52 36Q46 28 52 20Q58 12 52 6", "#94a3b8", 3.5), L("M66 36Q60 28 66 20Q72 12 66 6", "#94a3b8", 3.5)]),
        { k: "ellipse", cx: 50, cy: 86, rx: 38, ry: 7, fill: "#e8e1d4" },
        P("M20 44H74V66Q74 84 56 84H38Q20 84 20 66Z", "#c8855a"),
        { k: "ellipse", cx: 47, cy: 44, rx: 27, ry: 6, fill: "#5a3a22" },
        { k: "path", d: "M74 50H80Q90 50 90 60T80 70H73", fill: "none", stroke: "#c8855a", w: 6, cap: "round" },
      ];
    case "musica":
      return [
        L("M6 30H94M6 46H94M6 62H94M6 78H94", "#94a3b8", 1.5, { o: 0.5 }),
        G("flutuar", 0, [
          { k: "ellipse", cx: 30, cy: 76, rx: 11, ry: 8, fill: "#7c5cff", r: undefined },
          { k: "rect", x: 38, y: 28, w: 4, h: 48, rx: 2, fill: "#7c5cff" },
          P("M42 28Q60 32 56 52Q52 40 42 40Z", "#7c5cff"),
        ]),
        G("flutuar", 700, [
          { k: "ellipse", cx: 66, cy: 70, rx: 9, ry: 6.5, fill: "#ec4899" },
          { k: "ellipse", cx: 86, cy: 62, rx: 9, ry: 6.5, fill: "#ec4899" },
          { k: "rect", x: 72, y: 24, w: 4, h: 46, rx: 2, fill: "#ec4899" },
          { k: "rect", x: 92, y: 18, w: 4, h: 44, rx: 2, fill: "#ec4899" },
          P("M72 24 96 18V28L72 34Z", "#ec4899"),
        ]),
      ];
    default:
      throw new Error(`Tema de post desconhecido: ${id}`);
  }
}

// --- Saída SVG (usada pela prévia e, depois, pela geração de TS/Kotlin/CSS) ---
const a = (n, v) => (v === undefined ? "" : ` ${n}="${v}"`);
/** `animar`: com false, a arte sai parada (quadro final), como em "Remover animações". */
export function nosParaSvg(nos, animar = true) {
  return nos.map((n) => {
    if (n.k === "g") {
      const t = [];
      if (n.tx !== undefined) t.push(`translate(${n.tx} ${n.ty})`);
      if (n.s !== undefined) t.push(`scale(${n.s})`);
      if (n.r) t.push(`rotate(${n.r[0]} ${n.r[1]} ${n.r[2]})`);
      const filhos = nosParaSvg(n.c, animar);
      const dentro = n.anim && animar ? `<g class="tp-${n.anim}" style="animation-delay:${n.delay ?? 0}ms">${filhos}</g>` : filhos;
      return t.length ? `<g${a("transform", t.join(" "))}>${dentro}</g>` : dentro;
    }
    const cmum = `${a("fill", n.fill)}${a("stroke", n.stroke)}${a("stroke-width", n.w)}${a("stroke-linecap", n.cap)}${a("stroke-dasharray", n.da)}${a("opacity", n.o)}`;
    if (n.k === "path") return `<path${a("d", n.d)}${cmum}/>`;
    if (n.k === "circle") return `<circle${a("cx", n.cx)}${a("cy", n.cy)}${a("r", n.r)}${cmum}/>`;
    if (n.k === "ellipse") return `<ellipse${a("cx", n.cx)}${a("cy", n.cy)}${a("rx", n.rx)}${a("ry", n.ry)}${cmum}/>`;
    return `<rect${a("x", n.x)}${a("y", n.y)}${a("width", n.w)}${a("height", n.h)}${a("rx", n.rx)}${a("fill", n.fill)}${a("opacity", n.o)}/>`;
  }).join("");
}

// ---------------------------------------------------------------------------
// Layout do protótipo e-Stagram_Temas_de_Post (28/12/2026): grafismo atrás do motivo e ícone linear do selo.
// ---------------------------------------------------------------------------

/** Ícone linear do selo (viewBox 0 0 24 24, traço 1,8 em currentColor): identifica o tema sem repetir a ilustração. */
export const ICONES_SELO = {
  academia: "M2 10v4M5 6v12M8 8v8M8 12h8M16 8v8M19 6v12M22 10v4",
  corrida: "M4 6h6M2 10h6M6 14h5M5 18h15l1-4-6-2-3-7",
  natacao: "M2 8q3-3 5 0t5 0 5 0 5 0M2 13q3-3 5 0t5 0 5 0 5 0M2 18q3-3 5 0t5 0 5 0 5 0",
  churrasco: "M3 11h18a9 8 0 0 1-18 0M9 19l-2 3m8-3 2 3M8 8q-2-2 0-4m4 4q2-3 0-6m4 6q-2-2 0-4",
  carnaval: "M2 8q10-6 20 0-1 13-10 7Q3 21 2 8ZM6 10l3 1m9-1-3 1",
  futebol: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7l5 4-2 5H9l-2-5ZM12 7V2M7 11 3 9m14 2 4-2M9 16l-2 4m8-4 2 4",
  aniversario: "M4 10h16v10H4ZM4 14q2 3 4 0t4 0 4 0 4 0M8 10V6m8 4V6m-4 4V4",
  viagem: "M2 12l8-3 5-7 3 1-2 6 6 3v2l-6-1 2 7-3 1-5-8-8 1Z",
  cafe: "M3 9h14v6q0 5-7 5t-7-5ZM17 10q8 0 2 6h-2M6 6V3m4 3V2m4 4V3",
  musica: "M9 17V5l11-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
};

const R = (n, fn) => Array.from({ length: n }, (_, j) => fn(j)).flat();
const S = (d, w = 1.6, da) => ({ k: "path", d, fill: "none", stroke: "currentColor", w, cap: "round", ...(da ? { da } : {}) });

/**
 * Grafismo (viewBox 0 0 250 124, cor currentColor = cor do tema) que varia com o assunto e fica atrás do motivo.
 * `o` é a opacidade do conjunto (mais baixa nos de traço grosso). Gerado por regra fixa, sem aleatoriedade.
 */
export function grafismo(id) {
  const f = {
    academia: () => ({ o: 0.14, nos: R(7, (j) => S(`M${60 + j * 32} 132l58-140`, j % 2 ? 3 : 13)) }),
    corrida: () => ({ o: 0.29, nos: R(9, (j) => S(`M${(j * 18) % 70} ${j * 12 + 15}h${40 + j * 19}`, (j % 3) + 1, "24 8 6 6")) }),
    natacao: () => ({ o: 0.29, nos: R(5, (j) => S(`M2 ${55 + j * 14}q16-14 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0`, 2)) }),
    churrasco: () => ({ o: 0.14, nos: R(5, (j) => S(`M${36 + j * 50} 130q24-18 0-34t0-36 0-38`, 3, "12 6")) }),
    carnaval: () => ({ o: 0.14, nos: R(23, (j) => S(`M${25 + ((j * 41) % 220)} ${(j * 79) % 120}l${j % 2 ? 4 : -5} 6`, 3)) }),
    futebol: () => ({ o: 0.29, nos: [S("M60 0v108h211M115 0v76h155M117 54a25 25 0 0 1 0-50M217 0v125", 2)] }),
    aniversario: () => ({
      o: 0.29,
      nos: [...R(10, (j) => ({ k: "circle", cx: (j * 61) % 226 + 16, cy: (j * 31) % 113 + 5, r: (j % 5) + 2, fill: "currentColor" })), S("M14 4Q100 88 260 7", 2, "4 8")],
    }),
    viagem: () => ({ o: 0.29, nos: [S("M0 89C75 124 115 53 74 44S50 118 140 70L240 20", 2, "5 6"), { k: "circle", cx: 14, cy: 93, r: 5, fill: "currentColor" }] }),
    cafe: () => ({ o: 0.14, nos: R(4, (j) => S(`M${53 + j * 63} 125c-32-49 32-59 0-110`, 5, "23 8")) }),
    musica: () => ({
      o: 0.29,
      nos: R(40, (j) => {
        const h = 5 + Math.abs(Math.sin(j * 0.56)) * 28;
        return S(`M${j * 7} ${+(63 - h).toFixed(3)}v${+(h * 2).toFixed(3)}`, 3);
      }),
    }),
  }[id];
  if (!f) throw new Error(`tema sem grafismo: ${id}`);
  return f();
}
