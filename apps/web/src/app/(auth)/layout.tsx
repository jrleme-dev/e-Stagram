import Link from "next/link";
import { Logo } from "@/components/ui";
import { AlternarTema } from "@/components/shell/AlternarTema";
import { RedeDecorativa } from "@/features/acesso/RedeDecorativa";
import s from "@/features/acesso/acesso.module.css";

// Contêiner único das telas de acesso (v3): painel institucional à esquerda (some até 760 px) e formulário à direita.
// O tema vem do alternador global (mesma preferência do resto do app).
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="conteudo" className={s.authPagina}>
      <div className={s.authShell}>
        <aside className={s.authHero} aria-label="Sobre o e-Stagram">
          <Logo size={43} />
          <div className={s.heroCopy}>
            <p className={s.heroTitulo}>Mais perto de quem<br />faz parte do <span>seu dia.</span></p>
            <p className={s.heroTexto}>Converse, compartilhe momentos e mantenha seu grupo conectado em uma rede só para convidados.</p>
          </div>
          <RedeDecorativa />
        </aside>
        <section className={s.authLado} aria-label="Acesso à conta">
          <AlternarTema className={s.authTema} />
          <div className={s.authConteudo}>
            <div className={s.authMarcaMobile}><Logo size={38} /></div>
            {children}
            <nav className={s.rodapeAuth} aria-label="Documentos">
              <Link href="/termos">Termo de uso</Link>
              <Link href="/privacidade">Privacidade</Link>
            </nav>
          </div>
        </section>
      </div>
    </main>
  );
}
