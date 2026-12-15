import s from "./social.module.css";

type Midia = { alt?: string };

// Prévia: blocos no lugar das imagens (sem URL externa). Alt ausente vira rótulo neutro, sem inventar conteúdo.
export function MediaGrid({ midias }: { midias: Midia[] }) {
  const n = midias.length;
  return (
    <div className={s.grid} data-n={n} role="group" aria-label={`${n} ${n === 1 ? "imagem" : "imagens"} da publicação`}>
      {midias.map((m, i) => (
        <div key={i} className={s.tile} role="img" aria-label={m.alt ?? `Imagem ${i + 1} de ${n} da publicação`} />
      ))}
    </div>
  );
}
