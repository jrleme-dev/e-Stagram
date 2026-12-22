import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { listarOrganizadores } from "@/features/eventos/dados";
import { GerirOrganizadores } from "@/features/eventos/GerirOrganizadores";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Organizadores de eventos" };

export default async function AdminEventos() {
  await exigirMembro({ admin: true, proxima: "/admin/eventos" });
  const organizadores = await listarOrganizadores().catch(() => null);
  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Eventos: organizadores</h1>
      <p className={s.texto}>Organizadores criam eventos da empresa; o criador e os administradores editam e cancelam, e só administradores removem. Toda concessão e remoção vai para a auditoria.</p>
      {organizadores === null ? <Banner tom="warning">Não foi possível ler os organizadores agora.</Banner> : <GerirOrganizadores organizadores={organizadores} />}
    </main>
  );
}
