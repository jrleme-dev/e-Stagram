import type { Metadata } from "next";
import { CapturaInstant } from "@/features/instants/CapturaInstant";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Novo Instant" };

export default async function NovoInstantPage() {
  await exigirMembro({ proxima: "/instants/novo" });
  return <CapturaInstant />;
}
