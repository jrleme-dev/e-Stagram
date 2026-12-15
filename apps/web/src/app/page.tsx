import { redirect } from "next/navigation";
import { exigirMembro } from "@/lib/sessao";

export default async function Home() {
  await exigirMembro();
  redirect("/feed");
}
