import { redirect } from "next/navigation";
import { exigirMembro } from "@/lib/sessao";

export default async function MeuPerfil() {
  const eu = await exigirMembro();
  redirect(`/u/${eu.usuario}`);
}
