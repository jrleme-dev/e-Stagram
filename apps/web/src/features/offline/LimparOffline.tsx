"use client";

import { useEffect } from "react";
import { limparIdentidade } from "@/features/jogo/identidade";
import { limparSnapshot } from "./snapshot";

// Montado em /entrar: quem chega aqui não tem sessão (saiu, expirou, foi suspenso ou excluiu a conta),
// então nada da conta anterior pode ficar no aparelho.
export function LimparOffline() {
  useEffect(() => {
    limparSnapshot();
    limparIdentidade(); // ícone e recorde do jogo da manutenção também são da conta anterior
  }, []);
  return null;
}
