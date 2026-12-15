import Link from "next/link";
import { Card } from "@/components/ui";
import s from "./feed.module.css";

export function PainelSobre() {
  return (
    <Card className={s.panelCard}>
      <h2 className={s.panelTitle}>Sobre o e-Stagram</h2>
      <p className={s.legal}>
        Rede social interna, independente e voluntária. Os perfis são visíveis aos membros do grupo. O e-mail de cada pessoa fica visível só ao administrador.
      </p>
      <p className={s.legal}>
        <Link href="/termos">Termo de uso</Link>
        <Link href="/privacidade">Aviso de privacidade</Link>
      </p>
    </Card>
  );
}
