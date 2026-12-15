import type { Metadata } from "next";
import { EmBreve } from "@/components/shell/EmBreve";

export const metadata: Metadata = { title: "Notificações" };

export default function Page() {
  return <EmBreve titulo="Notificações" fatia={4} />;
}
