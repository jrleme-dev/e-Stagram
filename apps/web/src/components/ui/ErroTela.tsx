"use client";

import { Button, ErrorState } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";

// Conteúdo das telas de erro (error.tsx). Nunca mostra a mensagem do erro, o digest nem qualquer detalhe interno.
export function ErroTela({ retry }: { retry: () => void }) {
  const online = useOnline();
  return (
    <ErrorState
      titulo={online ? "Algo deu errado" : "Sem conexão"}
      texto={online ? "Não foi possível carregar esta tela. Tente de novo em instantes." : "Você está offline. Confira sua conexão e tente de novo."}
      acao={<Button variant="secondary" onClick={() => retry()}>Tentar de novo</Button>}
    />
  );
}
