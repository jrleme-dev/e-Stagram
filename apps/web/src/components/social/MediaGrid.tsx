import type { MidiaView } from "@/features/feed/tipos";
import s from "./social.module.css";

// Com `url` mostra a imagem (URL assinada, de curta duração); sem `url` (prévia) mostra um bloco neutro.
// width/height reservam o espaço e evitam salto de layout; o alt vem do autor, e sem alt a imagem tem rótulo neutro.
export function MediaGrid({ midias }: { midias: MidiaView[] }) {
  const n = midias.length;
  return (
    <div className={s.grid} data-n={n} role="group" aria-label={`${n} ${n === 1 ? "imagem" : "imagens"} da publicação`}>
      {midias.map((m, i) => {
        const rotulo = m.alt ?? `Imagem ${i + 1} de ${n} da publicação`;
        return m.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, já redimensionada no envio
          <img key={i} className={s.tileImg} src={m.url} alt={rotulo} width={m.largura} height={m.altura} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        ) : (
          <div key={i} className={s.tile} role="img" aria-label={rotulo} />
        );
      })}
    </div>
  );
}
