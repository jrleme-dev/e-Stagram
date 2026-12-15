"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

// Prévia local. Seguir é unilateral, sem aprovação; em falha, a fatia 4 restaura o estado anterior.
export function FollowButton({ nome }: { nome: string }) {
  const [seguindo, setSeguindo] = useState(false);
  return (
    <Button
      variant="secondary"
      aria-pressed={seguindo}
      aria-label={`${seguindo ? "Deixar de seguir" : "Seguir"} ${nome}`}
      onClick={() => setSeguindo((v) => !v)}
    >
      {seguindo ? "Seguindo" : "Seguir"}
    </Button>
  );
}
