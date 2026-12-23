import { redirect } from "next/navigation";

// A gestão de editores da Agenda ficou em Administração > Organizadores (junto com os Eventos).
export default function AdminAgenda() {
  redirect("/admin/organizadores");
}
