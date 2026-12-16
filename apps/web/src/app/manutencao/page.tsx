import type { Metadata } from "next";
import { Logo } from "@/components/ui";
import s from "./manutencao.module.css";

export const metadata: Metadata = { title: "Em manutenção", robots: { index: false, follow: false } };

// Exibida pelo proxy (com status 503) enquanto MANUTENCAO=1. Só HTML e CSS: sem script, sem dado de conta.
export default function Manutencao() {
  return (
    <main id="conteudo" className={s.pagina}>
      <div className={s.cena} aria-hidden="true">
        <span className={s.engrenagemGrande} />
        <span className={s.engrenagemPequena} />
      </div>
      <Logo size={36} />
      <h1 className={s.titulo}>Estamos atualizando o e-Stagram</h1>
      <p className={s.texto}>Voltamos em breve. Você não precisa fazer nada: tente de novo em alguns minutos.</p>
      <div className={s.pontos} role="status" aria-label="Atualização em andamento">
        <span /><span /><span />
      </div>
    </main>
  );
}
