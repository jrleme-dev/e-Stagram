import type { Metadata } from "next";
import { EmBreve } from "@/components/shell/EmBreve";

export const metadata: Metadata = { title: "Perfil" };

export default function Page() {
  return <EmBreve titulo="Perfil" fatia={3} />;
}
