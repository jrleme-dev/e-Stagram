"use client";

import { useEffect, useRef, useState } from "react";
import { useCurtida } from "./CurtidaContexto";
import type { MidiaView } from "@/features/feed/tipos";
import { IconButton, IconHeartFill, IconX } from "@/components/ui";
import s from "./social.module.css";

// Com `url` mostra a imagem (URL assinada, de curta duração); sem `url` (prévia) mostra um bloco neutro.
// width/height reservam o espaço e evitam salto de layout; o alt vem do autor, e sem alt a imagem tem rótulo neutro.
// Tocar numa imagem abre o visualizador (diálogo nativo): setas ou botões trocam de imagem, clique/toque amplia, Esc fecha.
export function MediaGrid({ midias }: { midias: MidiaView[] }) {
  const n = midias.length;
  const [aberta, setAberta] = useState<number | null>(null);
  const curtida = useCurtida();
  const [coracao, setCoracao] = useState(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);

  // Um clique abre a imagem; dois cliques seguidos (até 280 ms) curtem o post e não abrem nada.
  function aoClicar(i: number) {
    if (!curtida) { setAberta(i); return; }
    if (espera.current) {
      clearTimeout(espera.current);
      espera.current = null;
      void curtida.curtirSe();
      setCoracao((v) => v + 1);
      return;
    }
    espera.current = setTimeout(() => { espera.current = null; setAberta(i); }, 280);
  }
  // Uma imagem só: o quadro tem a proporção dela (sem corte). Várias: a grade fixa mostra cada uma inteira na célula.
  const unica = n === 1 ? midias[0] : undefined;
  const proporcao = unica?.largura && unica.altura ? { aspectRatio: `${unica.largura} / ${unica.altura}` } : undefined;
  const rotuloDe = (m: MidiaView, i: number) => m.alt ?? `Imagem ${i + 1} de ${n} da publicação`;
  return (
    <>
      <div className={s.grid} data-n={n} style={proporcao} role="group" aria-label={`${n} ${n === 1 ? "imagem" : "imagens"} da publicação`}>
        {midias.map((m, i) => {
          const rotulo = rotuloDe(m, i);
          return m.url ? (
            <button key={i} type="button" className={s.tileBtn} onClick={() => aoClicar(i)} aria-label={`Ampliar: ${rotulo}`} aria-haspopup="dialog">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, já redimensionada no envio */}
              <img className={s.tileImg} src={m.url} alt="" width={m.largura} height={m.altura} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
            </button>
          ) : (
            <div key={i} className={s.tile} role="img" aria-label={rotulo} />
          );
        })}
        {coracao > 0 ? (
          <span key={coracao} className={s.coracaoToque} aria-hidden="true"><IconHeartFill size={24} /></span>
        ) : null}
      </div>
      {aberta !== null ? <Visualizador midias={midias} inicial={aberta} aoFechar={() => setAberta(null)} /> : null}
    </>
  );
}

function Visualizador({ midias, inicial, aoFechar }: { midias: MidiaView[]; inicial: number; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(inicial);
  const [ampliada, setAmpliada] = useState(false);
  const total = midias.length;
  const m = midias[i];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function ir(delta: number) {
    setI((v) => (v + delta + total) % total);
    setAmpliada(false);
  }

  return (
    <dialog
      ref={ref}
      className={s.visualizador}
      aria-label={`Imagem ${i + 1} de ${total}`}
      onClose={aoFechar}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      onKeyDown={(e) => {
        if (total < 2) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); ir(-1); }
        if (e.key === "ArrowRight") { e.preventDefault(); ir(1); }
      }}
    >
      <div className={s.visualizadorTopo}>
        <span className={s.visualizadorContagem} aria-live="polite">{i + 1} de {total}</span>
        <IconButton label="Fechar a imagem" icon={<IconX />} onClick={() => ref.current?.close()} />
      </div>
      <div className={s.visualizadorPalco} data-ampliada={ampliada || undefined}>
        {m?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage
          <img
            className={s.visualizadorImg}
            src={m.url}
            alt={m.alt ?? `Imagem ${i + 1} de ${total} da publicação`}
            referrerPolicy="no-referrer"
            decoding="async"
            onClick={() => setAmpliada((v) => !v)}
            title={ampliada ? "Clique para reduzir" : "Clique para ampliar"}
          />
        ) : null}
      </div>
      {total > 1 ? (
        <div className={s.visualizadorNav}>
          <button type="button" className={s.visualizadorBotao} onClick={() => ir(-1)}>← Anterior</button>
          <button type="button" className={s.visualizadorBotao} onClick={() => ir(1)}>Próxima →</button>
        </div>
      ) : null}
    </dialog>
  );
}
