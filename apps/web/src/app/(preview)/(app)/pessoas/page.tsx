import type { Metadata } from "next";
import { EmBreve } from "@/components/shell/EmBreve";

export const metadata: Metadata = { title: "Pessoas" };

export default function Page() {
  return <EmBreve titulo="Pessoas" fatia={4} />;
}
