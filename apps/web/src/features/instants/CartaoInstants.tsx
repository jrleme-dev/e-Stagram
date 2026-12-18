import Link from "next/link";
import { IconCamera } from "@/components/ui";
import { contarRecebidos } from "./dados";
import s from "./instants.module.css";

// Cartão no topo do feed: quantos Instants esperando e o atalho para enviar. Nunca mostra conteúdo.
export async function CartaoInstants({ n: recebidos, className }: { n?: number; className?: string } = {}) {
  const n = recebidos ?? (await contarRecebidos());
  return (
    <section className={`${s.cartao} ${className ?? ""}`} aria-label="Instants">
      <div className={s.cartaoTexto}>
        <IconCamera size={20} />
        <p>
          {n > 0 ? <strong>{n} {n === 1 ? "Instant esperando" : "Instants esperando"}</strong> : "Nenhum Instant novo"}
        </p>
      </div>
      <div className={s.acoes}>
        <Link href="/instants" prefetch={false} className={s.linkBotao}>{n > 0 ? "Ver" : "Instants"}</Link>
        <Link href="/instants/novo" className={s.linkBotao}>Enviar um</Link>
      </div>
    </section>
  );
}
