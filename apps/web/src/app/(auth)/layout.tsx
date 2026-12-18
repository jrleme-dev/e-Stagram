import Link from "next/link";
import { Logo } from "@/components/ui";
import s from "@/features/acesso/acesso.module.css";

// Duas colunas ≥900 px: painel da marca (raio 24) e formulário de até 410 px. No mobile, só o formulário (v2.0 AUTH).
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className={s.pagina}>
      <div className={s.divisor}>
        <aside className={s.painelMarca} aria-label="Sobre o e-Stagram">
          <Logo size={44} />
          <p className={s.chamada}>A rede social fechada do seu grupo.</p>
          <p className={s.chamadaTexto}>Entre só com convite, converse e compartilhe com quem você já conhece.</p>
        </aside>
        <div className={s.cartao}>
          <div className={s.marca}><Logo size={36} /></div>
          {children}
          <nav className={s.rodape} aria-label="Documentos">
            <Link href="/termos">Termo de uso</Link>
            <Link href="/privacidade">Privacidade</Link>
          </nav>
        </div>
      </div>
    </main>
  );
}
