"use client";

import { ErroTela } from "@/components/ui/ErroTela";

export default function Erro({ retry }: { error: Error; retry: () => void }) {
  return <ErroTela retry={retry} />;
}
