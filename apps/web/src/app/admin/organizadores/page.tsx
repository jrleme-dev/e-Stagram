import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { listarEditores } from "@/features/agenda/dados";
import { listarOrganizadores } from "@/features/eventos/dados";
import { GerirPermissoes } from "@/features/organizadores/GerirPermissoes";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Organizadores" };

export default async function AdminOrganizadores() {
  await exigirMembro({ admin: true, proxima: "/admin/organizadores" });
  const [organizadores, editores] = await Promise.all([listarOrganizadores().catch(() => null), listarEditores().catch(() => null)]);
  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Organizadores</h1>
      <p className={s.texto}>
        Todo membro ativo já cria eventos (1 por dia e até 2 em andamento). Aqui você libera “Mais eventos” (até 10 por dia) e a publicação da Agenda diária. Administradores com 2FA já podem as duas coisas.
        Toda concessão e remoção vai para a auditoria.
      </p>
      {organizadores === null || editores === null
        ? <Banner tom="warning">Não foi possível ler as permissões agora.</Banner>
        : <GerirPermissoes organizadores={organizadores} editores={editores} />}
    </main>
  );
}
