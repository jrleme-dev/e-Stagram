"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import {
  CHAMA_MS, COLUNAS, LINHAS, PAVIO_MS, PILAR, CAIXA, VIDAS_INICIAIS,
  colocarBomba, criarJogo, mover, passo, proximaFase, type Estado,
} from "./motor";
import { iniciais, lerIdentidade, lerRecorde, salvarRecorde, type Identidade } from "./identidade";
import s from "./jogo.module.css";

const CELULA = 32;
const LARGURA = COLUNAS * CELULA;
const ALTURA = LINHAS * CELULA;

type Cores = {
  piso: string; pilar: string; borda: string; caixa: string; bomba: string; faisca: string; balao: string;
  texto: string; sobre: string; destaque: string; confete: string[];
};

// Canvas não enxerga variáveis CSS: lê os tokens semânticos do design (nenhuma cor literal aqui).
function lerCores(el: Element): Cores {
  const c = getComputedStyle(el);
  const v = (nome: string) => c.getPropertyValue(nome).trim() || "currentColor";
  return {
    piso: v("--bg-surface"), pilar: v("--bg-raised"), borda: v("--border-control"), caixa: v("--status-warning"),
    bomba: v("--text-primary"), faisca: v("--status-warning"), balao: v("--status-error"), texto: v("--text-primary"),
    sobre: v("--action-on"), destaque: v("--action-primary"),
    confete: [v("--action-primary"), v("--status-error"), v("--status-success"), v("--status-warning"), v("--accent-info")],
  };
}

function retanguloArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, a: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, l, a, r);
}

function desenhar(ctx: CanvasRenderingContext2D, e: Estado, cores: Cores, foto: HTMLImageElement | null, id: Identidade | null, calmo: boolean, agora: number) {
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = cores.piso;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  for (let y = 0; y < LINHAS; y++) {
    for (let x = 0; x < COLUNAS; x++) {
      const t = e.grade[y][x];
      const px = x * CELULA;
      const py = y * CELULA;
      if (t === PILAR) {
        ctx.fillStyle = cores.pilar;
        ctx.fillRect(px, py, CELULA, CELULA);
        ctx.strokeStyle = cores.borda;
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELULA - 1, CELULA - 1);
      } else if (t === CAIXA) {
        ctx.fillStyle = cores.caixa;
        ctx.globalAlpha = 0.85;
        retanguloArredondado(ctx, px + 3, py + 3, CELULA - 6, CELULA - 6, 5);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = cores.borda;
        ctx.stroke();
        ctx.strokeStyle = cores.texto;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(px + 9, py + 9); ctx.lineTo(px + CELULA - 9, py + CELULA - 9);
        ctx.moveTo(px + CELULA - 9, py + 9); ctx.lineTo(px + 9, py + CELULA - 9);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  // Bombas de confete: pulsam perto de estourar (parado, se a pessoa prefere menos movimento).
  for (const b of e.bombas) {
    const cx = b.x * CELULA + CELULA / 2;
    const cy = b.y * CELULA + CELULA / 2;
    const pulso = calmo ? 1 : 1 + 0.12 * Math.sin((PAVIO_MS - b.ms) / 70);
    ctx.fillStyle = cores.bomba;
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 11 * pulso, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cores.faisca;
    ctx.beginPath();
    ctx.arc(cx + 7, cy - 10, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chamas: pedacinhos de confete coloridos, determinísticos por casa.
  for (const c of e.chamas) {
    const vida = c.ms / CHAMA_MS;
    for (let i = 0; i < 6; i++) {
      const semente = c.x * 31 + c.y * 17 + i * 7;
      const ox = ((semente * 13) % 22) + 3;
      const oy = ((semente * 29) % 22) + 3;
      const sobe = calmo ? 0 : (1 - vida) * 8;
      ctx.fillStyle = cores.confete[semente % cores.confete.length];
      ctx.globalAlpha = calmo ? 0.9 : Math.max(0.2, vida);
      ctx.fillRect(c.x * CELULA + ox, c.y * CELULA + oy - sobe, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  for (const b of e.baloes) {
    const cx = b.x * CELULA + CELULA / 2;
    const cy = b.y * CELULA + CELULA / 2;
    const bal = calmo ? 0 : Math.sin(agora / 250 + b.x) * 1.5;
    ctx.fillStyle = cores.balao;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2 + bal, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cores.sobre;
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 4 + bal, 2.2, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy - 4 + bal, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cores.balao;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 10 + bal); ctx.lineTo(cx, cy + 14);
    ctx.stroke();
  }

  // Jogador: o ícone de perfil da própria pessoa (ou as iniciais) dentro de um anel.
  const j = e.jogador;
  const piscando = j.invulneravelMs > 0 && Math.floor(j.invulneravelMs / 110) % 2 === 0;
  if (e.fase !== "fim" && !piscando) {
    const cx = j.x * CELULA + CELULA / 2;
    const cy = j.y * CELULA + CELULA / 2;
    const raio = 13;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, raio, 0, Math.PI * 2);
    ctx.clip();
    if (foto && foto.complete && foto.naturalWidth > 0) {
      ctx.drawImage(foto, cx - raio, cy - raio, raio * 2, raio * 2);
    } else {
      ctx.fillStyle = cores.destaque;
      ctx.fillRect(cx - raio, cy - raio, raio * 2, raio * 2);
      ctx.fillStyle = cores.sobre;
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(id ? iniciais(id.nome) : "?", cx, cy + 1);
    }
    ctx.restore();
    ctx.strokeStyle = cores.destaque;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, raio, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function Tecla({ classe, rotulo, seta, dx, dy, aoSegurar, aoSoltar }: {
  classe: string; rotulo: string; seta: string; dx: number; dy: number; aoSegurar: (dx: number, dy: number) => void; aoSoltar: () => void;
}) {
  return (
    <button
      type="button"
      className={`${s.tecla} ${classe}`}
      aria-label={rotulo}
      onPointerDown={(ev) => { ev.preventDefault(); aoSegurar(dx, dy); }}
      onPointerUp={aoSoltar}
      onPointerLeave={aoSoltar}
      onPointerCancel={aoSoltar}
      // Ativação por teclado/leitor de tela (clique sem ponteiro): um passo só.
      onClick={(ev) => { if (ev.detail === 0) { aoSegurar(dx, dy); setTimeout(aoSoltar, 150); } }}
    >
      {seta}
    </button>
  );
}

type Hud = { pontos: number; vidas: number; nivel: number; fase: Estado["fase"] };

export function JogoEspera() {
  const [aberto, setAberto] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [hud, setHud] = useState<Hud>({ pontos: 0, vidas: VIDAS_INICIAIS, nivel: 1, fase: "jogando" });
  const [recorde, setRecorde] = useState(0);
  const [id, setId] = useState<Identidade | null>(null);

  const areaRef = useRef<HTMLDivElement>(null);
  const telaRef = useRef<HTMLCanvasElement>(null);
  const estadoRef = useRef<Estado | null>(null);
  const pausadoRef = useRef(false);
  const fotoRef = useRef<HTMLImageElement | null>(null);
  const segurandoRef = useRef<{ dx: number; dy: number } | null>(null);
  const hudRef = useRef<Hud | null>(null);

  const publicar = useCallback((e: Estado) => {
    const novo = { pontos: e.pontos, vidas: e.vidas, nivel: e.nivel, fase: e.fase };
    const velho = hudRef.current;
    if (velho && velho.pontos === novo.pontos && velho.vidas === novo.vidas && velho.nivel === novo.nivel && velho.fase === novo.fase) return;
    hudRef.current = novo;
    setHud(novo);
    if (novo.fase === "fim") {
      salvarRecorde(novo.pontos);
      setRecorde(lerRecorde());
    }
  }, []);

  const novoJogo = useCallback(() => {
    const e = criarJogo();
    estadoRef.current = e;
    segurandoRef.current = null;
    pausadoRef.current = false;
    setPausado(false);
    publicar(e);
  }, [publicar]);

  const abrir = useCallback(() => {
    const identidade = lerIdentidade();
    setId(identidade);
    setRecorde(lerRecorde());
    fotoRef.current = null;
    if (identidade?.foto) {
      const img = new Image();
      img.src = identidade.foto; // data: já validado em lerIdentidade
      fotoRef.current = img;
    }
    novoJogo();
    setAberto(true);
  }, [novoJogo]);

  const alternarPausa = useCallback(() => {
    pausadoRef.current = !pausadoRef.current;
    setPausado(pausadoRef.current);
  }, []);

  const avancarFase = useCallback(() => {
    const e = estadoRef.current;
    if (!e || e.fase !== "fase_vencida") return;
    estadoRef.current = proximaFase(e);
    publicar(estadoRef.current);
  }, [publicar]);

  // Laço do jogo, teclado e pausa automática com a aba escondida.
  useEffect(() => {
    if (!aberto) return;
    const tela = telaRef.current;
    const area = areaRef.current;
    const ctx = tela?.getContext("2d");
    if (!tela || !area || !ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    tela.width = LARGURA * dpr;
    tela.height = ALTURA * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cores = lerCores(area);
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let anterior = performance.now();
    let quadro = 0;
    const laco = (agora: number) => {
      const e = estadoRef.current;
      const dt = Math.min(100, agora - anterior);
      anterior = agora;
      if (e) {
        if (!pausadoRef.current) {
          const d = segurandoRef.current;
          if (d) mover(e, d.dx, d.dy);
          passo(e, dt);
          publicar(e);
        }
        desenhar(ctx, e, cores, fotoRef.current, id, calmo, agora);
      }
      quadro = requestAnimationFrame(laco);
    };
    quadro = requestAnimationFrame(laco);

    const teclas: Record<string, { dx: number; dy: number }> = {
      ArrowUp: { dx: 0, dy: -1 }, w: { dx: 0, dy: -1 }, ArrowDown: { dx: 0, dy: 1 }, s: { dx: 0, dy: 1 },
      ArrowLeft: { dx: -1, dy: 0 }, a: { dx: -1, dy: 0 }, ArrowRight: { dx: 1, dy: 0 }, d: { dx: 1, dy: 0 },
    };
    const aoApertar = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      const dir = teclas[k];
      const e = estadoRef.current;
      if (dir) {
        ev.preventDefault(); // setas não rolam a página enquanto se joga
        segurandoRef.current = dir;
      } else if ((k === " " || k === "x" || k === "b") && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        if (e && !pausadoRef.current) colocarBomba(e);
      } else if (k === "p") {
        alternarPausa();
      }
    };
    const aoSoltar = (ev: KeyboardEvent) => {
      const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      const dir = teclas[k];
      const atual = segurandoRef.current;
      if (dir && atual && atual.dx === dir.dx && atual.dy === dir.dy) segurandoRef.current = null;
    };
    const aoEsconder = () => {
      if (document.hidden && !pausadoRef.current) {
        pausadoRef.current = true;
        setPausado(true);
      }
    };
    window.addEventListener("keydown", aoApertar);
    window.addEventListener("keyup", aoSoltar);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("keydown", aoApertar);
      window.removeEventListener("keyup", aoSoltar);
      document.removeEventListener("visibilitychange", aoEsconder);
    };
  }, [aberto, id, publicar, alternarPausa]);

  const aoSegurar = useCallback((dx: number, dy: number) => { segurandoRef.current = { dx, dy }; }, []);
  const aoSoltarTecla = useCallback(() => { segurandoRef.current = null; }, []);

  if (!aberto) {
    return (
      <div className={s.convite}>
        <Button variant="secondary" onClick={abrir}>Jogar enquanto espera</Button>
      </div>
    );
  }

  const nomeJogador = id ? `@${id.usuario}` : "Convidado";
  return (
    <section className={s.jogo} aria-label="Festa do Confete, jogo para esperar">
      <div className={s.placar}>
        <span className={s.quem}>
          <span className={s.foto} aria-hidden="true" data-iniciais={id?.foto ? undefined : id ? iniciais(id.nome) : "?"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {id?.foto ? <img src={id.foto} alt="" width={32} height={32} /> : null}
          </span>
          <span>
            <span className={s.nome}>{nomeJogador}</span>
            <span className={s.sub}>Fase {hud.nivel}{recorde > 0 ? ` · recorde ${recorde}` : ""}</span>
          </span>
        </span>
        <span className={s.numeros}>
          <span aria-label={`${hud.pontos} pontos`}>{hud.pontos} pts</span>
          <span aria-label={`${hud.vidas} vidas`} className={s.vidas}>{"♥".repeat(hud.vidas) || "–"}</span>
        </span>
      </div>

      <div className={s.area} ref={areaRef}>
        <canvas
          ref={telaRef}
          className={s.tela}
          role="img"
          aria-label="Arena do jogo: leve sua bolinha pelos corredores, estoure caixas e balões com bombas de confete."
        />
        {pausado && hud.fase === "jogando" ? (
          <div className={s.cortina} role="status">
            <strong>Pausado</strong>
            <Button onClick={alternarPausa}>Continuar</Button>
          </div>
        ) : null}
        {hud.fase === "fase_vencida" ? (
          <div className={s.cortina} role="status">
            <strong>Fase {hud.nivel} vencida! +500</strong>
            <Button onClick={avancarFase}>Próxima fase</Button>
          </div>
        ) : null}
        {hud.fase === "fim" ? (
          <div className={s.cortina} role="status">
            <strong>Fim de jogo: {hud.pontos} pontos</strong>
            <Button onClick={novoJogo}>Jogar de novo</Button>
          </div>
        ) : null}
      </div>

      <div className={s.controles}>
        <div className={s.cruz} role="group" aria-label="Direção">
          <Tecla classe={s.cima} rotulo="Subir" seta="▲" dx={0} dy={-1} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.esq} rotulo="Ir para a esquerda" seta="◀" dx={-1} dy={0} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.dir} rotulo="Ir para a direita" seta="▶" dx={1} dy={0} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.baixo} rotulo="Descer" seta="▼" dx={0} dy={1} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
        </div>
        <div className={s.acoes}>
          <button type="button" className={s.bomba} onClick={() => { const e = estadoRef.current; if (e && !pausadoRef.current) colocarBomba(e); }}>Bomba</button>
          <button type="button" className={s.pausa} onClick={alternarPausa}>{pausado ? "Continuar" : "Pausar"}</button>
        </div>
      </div>
      <p className={s.dica}>Setas ou WASD para andar, espaço para soltar a bomba, P para pausar. Quando a atualização terminar, é só recarregar a página.</p>
    </section>
  );
}
