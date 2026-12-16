import Link from "next/link";
import { segmentar } from "./texto";
import s from "./mencoes.module.css";

// Renderiza o texto como nós React (nunca HTML bruto): o React escapa tudo. O @ vira link só para quem o banco confirmou.
export function TextoComMencoes({ texto, mencionados }: { texto: string; mencionados?: string[] }) {
  if (!mencionados || mencionados.length === 0) return <>{texto}</>;
  const trechos = segmentar(texto, new Set(mencionados));
  return (
    <>
      {trechos.map((t, i) =>
        t.tipo === "mencao" ? (
          <Link key={i} href={`/u/${t.usuario}`} className={s.mencao}>{t.valor}</Link>
        ) : (
          <span key={i}>{t.valor}</span>
        ),
      )}
    </>
  );
}
