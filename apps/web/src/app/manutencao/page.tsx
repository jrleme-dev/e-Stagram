import type { Metadata } from "next";
import { Logo } from "@/components/ui";
import { JogoEspera } from "@/features/jogo/JogoEspera";
import s from "./manutencao.module.css";

export const metadata: Metadata = { title: "Em manutenção", robots: { index: false, follow: false } };

// Exibida pelo proxy (com status 503) enquanto MANUTENCAO=1. Sem dado de conta e sem chamar o banco (que pode estar em
// migração). O jogo só começa quando a pessoa clica; ele usa o ícone guardado neste aparelho (features/jogo/identidade.ts).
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
      <JogoEspera />
    </main>
  );
}
