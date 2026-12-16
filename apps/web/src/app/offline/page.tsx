import type { Metadata } from "next";
import { Logo } from "@/components/ui";
import { FeedOffline } from "@/features/offline/FeedOffline";
import s from "@/features/offline/offline.module.css";

export const metadata: Metadata = { title: "Offline", robots: { index: false, follow: false } };

// Rota pública (o service worker a guarda para quando não há conexão). Não busca nada no servidor: lê só o
// que este aparelho salvou, no navegador, na última visita ao feed.
export default function Offline() {
  return (
    <main id="conteudo" className={s.pagina}>
      <div className={s.topo}><Logo size={32} /></div>
      <h1 className={s.titulo}>Sem conexão</h1>
      <FeedOffline />
    </main>
  );
}
