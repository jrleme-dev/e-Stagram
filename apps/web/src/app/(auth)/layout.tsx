import Link from "next/link";
import { Logo } from "@/components/ui";
import s from "@/features/acesso/acesso.module.css";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className={s.pagina}>
      <div className={s.cartao}>
        <div className={s.marca}><Logo size={36} /></div>
        {children}
        <nav className={s.rodape} aria-label="Documentos">
          <Link href="/termos">Termo de uso</Link>
          <Link href="/privacidade">Privacidade</Link>
        </nav>
      </div>
    </main>
  );
}
