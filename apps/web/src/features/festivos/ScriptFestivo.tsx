import { headers } from "next/headers";
import { festivoDoDia, hojeBrasilia, type Excecoes } from "@/lib/festivos";
import { scriptFestivo } from "@/lib/festivos-script";

/** Tema festivo do dia (com as exceções) aplicado antes da primeira pintura. Conteúdo gerado por `scriptFestivo` (paleta aprovada ou nada). */
export async function ScriptFestivo({ excecoes }: { excecoes: Excecoes }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const paleta = festivoDoDia(hojeBrasilia(), excecoes)?.paleta ?? null;
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: scriptFestivo(paleta) }} />;
}
