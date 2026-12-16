"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { CAIXA, COLUNAS, LINHAS, PAVIO_MS, PILAR, CHAMA_MS } from "./motor";
import { lerCores, type Cores } from "./cores";
import { Tecla } from "./Tecla";
import { apelidoPadrao, limparApelido, novoId, rotuloFase, segundosRestantes } from "./protocolo";
import { abrirSala, type Sala } from "./sala";
import { MAX_JOGADORES, VIDAS_RODADA, type Estado } from "./versus";
import s from "./jogo.module.css";

const CELULA = 32;
const LARGURA = COLUNAS * CELULA;
const ALTURA = LINHAS * CELULA;
const CHAVE_APELIDO = "estagram.jogo.apelido.v1";

function lerApelidoSalvo(): string {
  try {
    return limparApelido(localStorage.getItem(CHAVE_APELIDO)) ?? "";
  } catch {
    return "";
  }
}

function desenhar(ctx: CanvasRenderingContext2D, e: Estado, cores: Cores, meu: string, calmo: boolean) {
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = cores.piso;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  for (let y = 0; y < LINHAS; y++) {
    for (let x = 0; x < COLUNAS; x++) {
      const t = e.grade[y]?.[x];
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
        ctx.beginPath();
        ctx.roundRect(px + 3, py + 3, CELULA - 6, CELULA - 6, 5);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = cores.borda;
        ctx.stroke();
      }
    }
  }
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
  for (const c of e.chamas) {
    const vida = Math.min(1, c.ms / CHAMA_MS);
    for (let i = 0; i < 6; i++) {
      const semente = c.x * 31 + c.y * 17 + i * 7;
      ctx.fillStyle = cores.confete[semente % cores.confete.length];
      ctx.globalAlpha = calmo ? 0.9 : Math.max(0.2, vida);
      ctx.fillRect(c.x * CELULA + ((semente * 13) % 22) + 3, c.y * CELULA + ((semente * 29) % 22) + 3 - (calmo ? 0 : (1 - vida) * 8), 6, 6);
    }
    ctx.globalAlpha = 1;
  }
  // Jogadores: círculo na cor da vaga (tokens), inicial do apelido e nome acima; anel mais grosso em quem é você.
  for (const j of e.jogadores) {
    if (!j.vivo) continue;
    if (j.invulneravelMs > 0 && Math.floor(j.invulneravelMs / 110) % 2 === 0) continue;
    const cx = j.x * CELULA + CELULA / 2;
    const cy = j.y * CELULA + CELULA / 2;
    const cor = cores.confete[j.slot % cores.confete.length];
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cores.texto;
    ctx.lineWidth = j.id === meu ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = cores.sobre;
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(Array.from(j.apelido)[0]?.toUpperCase() ?? "?", cx, cy + 1);
    ctx.fillStyle = cores.texto;
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.fillText(j.apelido, Math.min(LARGURA - 24, Math.max(24, cx)), Math.max(8, cy - 19));
  }
}

type Visao = {
  status: string; fase: string; contagem: number | null; souHost: boolean; vencedor: string | null;
  placar: Array<{ id: string; apelido: string; slot: number; vidas: number; pontos: number; vitorias: number; vivo: boolean }>; espectador: boolean;
};

const TECLAS: Record<string, { dx: number; dy: number }> = {
  ArrowUp: { dx: 0, dy: -1 }, w: { dx: 0, dy: -1 }, ArrowDown: { dx: 0, dy: 1 }, s: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, a: { dx: -1, dy: 0 }, ArrowRight: { dx: 1, dy: 0 }, d: { dx: 1, dy: 0 },
};

export function JogoSala({ aoSair }: { aoSair: () => void }) {
  const [apelido, setApelido] = useState(() => lerApelidoSalvo());
  const [erro, setErro] = useState<string | null>(null);
  const [entrou, setEntrou] = useState(false);
  const [meuId, setMeuId] = useState("");
  const [visao, setVisao] = useState<Visao | null>(null);
  const salaRef = useRef<Sala | null>(null);
  const idRef = useRef("");
  const areaRef = useRef<HTMLDivElement>(null);
  const telaRef = useRef<HTMLCanvasElement>(null);
  const segurandoRef = useRef<{ dx: number; dy: number } | null>(null);
  const enviadoRef = useRef("0,0");

  const enviarDirecao = useCallback(() => {
    const d = segurandoRef.current ?? { dx: 0, dy: 0 };
    const chave = `${d.dx},${d.dy}`;
    if (chave === enviadoRef.current) return;
    enviadoRef.current = chave;
    salaRef.current?.comando(d.dx, d.dy);
  }, []);

  const soltarBomba = useCallback(() => {
    const d = segurandoRef.current ?? { dx: 0, dy: 0 };
    salaRef.current?.comando(d.dx, d.dy, true);
  }, []);

  const entrar = useCallback(async (ev: React.FormEvent) => {
    ev.preventDefault();
    const limpo = apelido.trim() === "" ? apelidoPadrao(idRef.current || novoId()) : limparApelido(apelido);
    if (!limpo) {
      setErro("Use de 2 a 12 caracteres: letras, números, espaço, ponto, hífen ou sublinhado.");
      return;
    }
    setErro(null);
    try { localStorage.setItem(CHAVE_APELIDO, limpo); } catch { /* sem armazenamento: segue sem lembrar */ }
    try {
      const { criarTransporteRealtime } = await import("./transporteRealtime");
      const transporte = await criarTransporteRealtime();
      idRef.current = novoId();
      salaRef.current = abrirSala({ id: idRef.current, apelido: limpo, transporte, agora: () => Date.now() });
      setMeuId(idRef.current);
      setEntrou(true);
    } catch {
      setErro("Não foi possível abrir a sala agora. Tente de novo em instantes ou jogue sozinho.");
    }
  }, [apelido]);

  const sair = useCallback(() => {
    salaRef.current?.encerrar();
    salaRef.current = null;
    aoSair();
  }, [aoSair]);

  useEffect(() => () => { salaRef.current?.encerrar(); salaRef.current = null; }, []);

  useEffect(() => {
    if (!entrou) return;
    const tela = telaRef.current;
    const area = areaRef.current;
    const ctx = tela?.getContext("2d");
    const sala = salaRef.current;
    if (!tela || !area || !ctx || !sala) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    tela.width = LARGURA * dpr;
    tela.height = ALTURA * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cores = lerCores(area);
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let anterior = performance.now();
    let quadro = 0;
    let ultimaVisao = 0;
    const laco = (agora: number) => {
      const dt = agora - anterior;
      anterior = agora;
      sala.tick(dt);
      const e = sala.estado();
      desenhar(ctx, e, cores, sala.id, calmo);
      if (agora - ultimaVisao > 200) { // a faixa de texto não precisa de 60 quadros por segundo
        ultimaVisao = agora;
        const eu = e.jogadores.find((j) => j.id === sala.id);
        setVisao({
          status: sala.status(), fase: rotuloFase(e), contagem: segundosRestantes(e), souHost: sala.souHost(), vencedor: e.jogadores.find((j) => j.id === e.vencedor)?.apelido ?? null,
          placar: e.jogadores.map((j) => ({ id: j.id, apelido: j.apelido, slot: j.slot, vidas: j.vidas, pontos: j.pontos, vitorias: j.vitorias, vivo: j.vivo })),
          espectador: !eu || (!eu.vivo && e.fase === "jogando"),
        });
      }
      quadro = requestAnimationFrame(laco);
    };
    quadro = requestAnimationFrame(laco);

    const aoApertar = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target instanceof HTMLInputElement) return;
      const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      const dir = TECLAS[k];
      if (dir) {
        ev.preventDefault();
        segurandoRef.current = dir;
        enviarDirecao();
      } else if ((k === " " || k === "x" || k === "b") && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        if (!ev.repeat) soltarBomba();
      }
    };
    const aoSoltar = (ev: KeyboardEvent) => {
      const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      const dir = TECLAS[k];
      const atual = segurandoRef.current;
      if (dir && atual && atual.dx === dir.dx && atual.dy === dir.dy) { segurandoRef.current = null; enviarDirecao(); }
    };
    const aoEsconder = () => { if (document.hidden) { segurandoRef.current = null; enviarDirecao(); } };
    window.addEventListener("keydown", aoApertar);
    window.addEventListener("keyup", aoSoltar);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("keydown", aoApertar);
      window.removeEventListener("keyup", aoSoltar);
      document.removeEventListener("visibilitychange", aoEsconder);
    };
  }, [entrou, enviarDirecao, soltarBomba]);

  const aoSegurar = useCallback((dx: number, dy: number) => { segurandoRef.current = { dx, dy }; enviarDirecao(); }, [enviarDirecao]);
  const aoSoltarTecla = useCallback(() => { segurandoRef.current = null; enviarDirecao(); }, [enviarDirecao]);

  if (!entrou) {
    return (
      <form className={s.jogo} onSubmit={entrar} aria-label="Entrar na sala de espera com outras pessoas">
        <label className={s.nome} htmlFor="apelido-jogo">Seu apelido na sala</label>
        <input
          id="apelido-jogo"
          className={s.campo}
          value={apelido}
          onChange={(ev) => setApelido(ev.target.value)}
          maxLength={12}
          autoComplete="off"
          placeholder="Ex.: Ana"
          aria-describedby="apelido-ajuda"
        />
        <p id="apelido-ajuda" className={s.dica}>
          A sala é aberta a quem está esperando agora (até {MAX_JOGADORES} pessoas). Use um apelido: seu nome de usuário e sua foto não aparecem aqui.
        </p>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
        <div className={s.linha}>
          <Button type="submit">Entrar na sala</Button>
          <Button type="button" variant="secondary" onClick={aoSair}>Voltar</Button>
        </div>
      </form>
    );
  }

  return (
    <section className={s.jogo} aria-label="Festa do Confete, sala com outras pessoas">
      <ul className={s.placarSala} aria-label="Placar da sala">
        {(visao?.placar ?? []).map((j) => (
          <li key={j.id} className={j.vivo ? undefined : s.fora} data-slot={j.slot}>
            <span className={s.bolinha} data-slot={j.slot} aria-hidden="true" />
            <span className={s.nome}>{j.apelido}{j.id === meuId ? " (você)" : ""}</span>
            <span className={s.vidas} aria-label={`${j.vidas} vidas`}>{"♥".repeat(Math.min(j.vidas, VIDAS_RODADA)) || "–"}</span>
            <span aria-label={`${j.pontos} pontos, ${j.vitorias} vitórias`}>{j.pontos} pts · {j.vitorias}🏆</span>
          </li>
        ))}
      </ul>
      <div className={s.area} ref={areaRef}>
        <canvas ref={telaRef} className={s.tela} role="img" aria-label="Arena: cada pessoa na sala é uma bolinha colorida; a bomba de confete de uma machuca as outras." />
        <div className={s.faixa} role="status">
          {visao?.status === "erro" ? "Conexão perdida: tentando reconectar…"
            : visao?.contagem ? `${visao.fase} ${visao.contagem}`
            : visao?.vencedor && visao.fase === "Fim da rodada" ? `${visao.vencedor} venceu a rodada!`
            : visao?.espectador && visao.fase === "Valendo!" ? "Você caiu. Espere a próxima rodada." : visao?.fase ?? "Conectando…"}
        </div>
      </div>
      <div className={s.controles}>
        <div className={s.cruz} role="group" aria-label="Direção">
          <Tecla classe={s.cima} rotulo="Subir" seta="▲" dx={0} dy={-1} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.esq} rotulo="Ir para a esquerda" seta="◀" dx={-1} dy={0} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.dir} rotulo="Ir para a direita" seta="▶" dx={1} dy={0} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
          <Tecla classe={s.baixo} rotulo="Descer" seta="▼" dx={0} dy={1} aoSegurar={aoSegurar} aoSoltar={aoSoltarTecla} />
        </div>
        <div className={s.acoes}>
          <button type="button" className={s.bomba} onClick={soltarBomba}>Bomba</button>
          <button type="button" className={s.pausa} onClick={sair}>Sair da sala</button>
        </div>
      </div>
      <p className={s.dica}>Setas ou WASD para andar, espaço para soltar a bomba. Acertar outra pessoa vale 100 pontos; vencer a rodada, 300.</p>
    </section>
  );
}
