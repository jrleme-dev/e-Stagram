"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui";

/** Refaz a consulta da página (sem recarregar tudo). O botão mostra o carregamento e não aceita clique repetido. */
export function TentarDeNovo() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return <Button variant="secondary" loading={pendente} onClick={() => iniciar(() => router.refresh())}>Tentar de novo</Button>;
}
