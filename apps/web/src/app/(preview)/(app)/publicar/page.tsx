import type { Metadata } from "next";
import { EmBreve } from "@/components/shell/EmBreve";

export const metadata: Metadata = { title: "Publicar" };

export default function Page() {
  return <EmBreve titulo="Publicar" fatia={3} />;
}
