import { NextResponse } from "next/server";

// Estado do serviço, sem dado de conta. O app Android consulta aqui para saber se há manutenção.
// Com MANUTENCAO=1 o proxy responde 503 antes de chegar aqui; este handler cobre o caso normal.
export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json({ manutencao: false }, { headers: { "Cache-Control": "no-store" } });
}
