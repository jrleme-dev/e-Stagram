import { redirect } from "next/navigation";

// A gestão de organizadores de eventos ficou em Administração > Organizadores (junto com a Agenda).
export default function AdminEventos() {
  redirect("/admin/organizadores");
}
