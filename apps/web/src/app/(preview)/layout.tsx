import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui";

// Rotas de prévia (catálogo e shell com dados fictícios). Existem em `next dev` ou quando PREVIEW_UI=1
// (variável de servidor, nunca NEXT_PUBLIC). Em produção ficam como 404 até as fatias reais as substituírem.
export default function PreviewLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV !== "development" && process.env.PREVIEW_UI !== "1") notFound();
  return <ToastProvider>{children}</ToastProvider>;
}
