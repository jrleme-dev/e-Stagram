import type { Metadata } from "next";
import { Central } from "@/features/instants/Central";
import { listarEnviados, listarRecebidos, listarSilenciados } from "@/features/instants/dados";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Instants" };

// A central nunca carrega foto nem legenda de Instant recebido. Cada coluna falha de forma independente:
// erro de consulta mostra erro com nova tentativa, nunca "vazio".
export default async function InstantsPage() {
  await exigirMembro({ proxima: "/instants" });
  const [recebidos, enviados, silenciados] = await Promise.all([listarRecebidos().catch(() => null), listarEnviados().catch(() => null), listarSilenciados().catch(() => null)]);
  return <Central recebidos={recebidos} enviados={enviados} silenciados={silenciados} />;
}
