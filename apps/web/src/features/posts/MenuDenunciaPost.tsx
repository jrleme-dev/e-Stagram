"use client";

import { useState } from "react";
import { MenuAcoes } from "@/components/ui";
import { DialogoDenuncia } from "@/features/governanca/BotaoDenunciar";

/** Menu de três pontos do post de outra pessoa: hoje só "Denunciar" (a permissão e o limite são do banco). */
export function MenuDenunciaPost({ id }: { id: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <MenuAcoes label="Mais ações do post" itens={[{ rotulo: "Denunciar", perigo: true, aoSelecionar: () => setAberto(true) }]} />
      {aberto ? <DialogoDenuncia tipo="post" alvo={id} aoFechar={() => setAberto(false)} /> : null}
    </>
  );
}
