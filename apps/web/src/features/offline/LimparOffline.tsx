"use client";

import { useEffect } from "react";
import { limparSnapshot } from "./snapshot";

// Montado em /entrar: quem chega aqui não tem sessão (saiu, expirou, foi suspenso ou excluiu a conta),
// então nada da conta anterior pode ficar no aparelho.
export function LimparOffline() {
  useEffect(() => {
    limparSnapshot();
  }, []);
  return null;
}
