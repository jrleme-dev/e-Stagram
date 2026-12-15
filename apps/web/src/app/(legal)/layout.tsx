import Link from "next/link";
import { Logo } from "@/components/ui";
import s from "@/features/acesso/acesso.module.css";

export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className={s.legal}>
      <Link href="/entrar" aria-label="e-Stagram: voltar ao início"><Logo size={32} /></Link>
      {children}
    </main>
  );
}
