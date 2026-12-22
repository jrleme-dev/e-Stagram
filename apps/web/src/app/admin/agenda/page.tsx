import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { listarEditores } from "@/features/agenda/dados";
import { GerirEditores } from "@/features/agenda/GerirEditores";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Editores da Agenda" };

export default async function AdminAgenda() {
  await exigirMembro({ admin: true, proxima: "/admin/agenda" });
  const editores = await listarEditores().catch(() => null);
  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Agenda: editores</h1>
      <p className={s.texto}>Editores publicam a Agenda Diária e as Especiais. Administradores com 2FA também editam. Toda concessão e remoção vai para a auditoria.</p>
      {editores === null ? <Banner tom="warning">Não foi possível ler os editores agora.</Banner> : <GerirEditores editores={editores} />}
    </main>
  );
}
