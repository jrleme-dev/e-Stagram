"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconShield } from "@/components/ui";
import s from "./governanca.module.css";

const LINKS = [
  { href: "/admin/denuncias", rotulo: "Denúncias" },
  { href: "/admin/membros", rotulo: "Membros" },
  { href: "/admin/convites", rotulo: "Convites" },
  { href: "/admin/tickets", rotulo: "Tickets" },
  { href: "/admin/organizadores", rotulo: "Organizadores" },
  { href: "/admin/temas", rotulo: "Temas" },
  { href: "/admin/auditoria", rotulo: "Auditoria" },
  { href: "/admin/manutencao", rotulo: "Manutenção" },
] as const;

export function NavAdmin() {
  const caminho = usePathname();
  return (
    <header className={s.adminBarra}>
    <nav className={s.adminNav} aria-label="Administração">
      <span className={s.adminMarca}><IconShield size={20} /> Administração</span>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={caminho === l.href || caminho.startsWith(l.href + "/") ? "page" : undefined}>{l.rotulo}</Link>
      ))}
      <Link href="/feed">← Voltar ao app</Link>
    </nav>
    </header>
  );
}
