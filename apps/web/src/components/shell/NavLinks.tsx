"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CountBadge, IconBell, IconHome, IconPlus, IconUser, IconUsers } from "@/components/ui";
import { DESTINOS, type Destino } from "./nav";
import s from "./shell.module.css";

const ICONES = { home: IconHome, users: IconUsers, plus: IconPlus, bell: IconBell, user: IconUser } as const;

export function NavLinks({ variante, naoLidas = 0 }: { variante: "lateral" | "inferior"; naoLidas?: number }) {
  const caminho = usePathname();
  return (
    <ul className={variante === "lateral" ? s.navList : s.bottomList}>
      {DESTINOS.map((d: Destino) => {
        const Icone = ICONES[d.icone];
        const ativo = caminho === d.href || caminho.startsWith(`${d.href}/`);
        const destaque = variante === "lateral" && d.id === "publicar";
        if (destaque) return null; // na lateral, "Novo post" é um botão próprio
        return (
          <li key={d.id}>
            <Link href={d.href} className={s.navItem} aria-current={ativo ? "page" : undefined} title={d.rotulo}>
              <span className={s.navIcon}>
                <Icone size={24} />
                {d.id === "notificacoes" ? <span className={s.navBadge}><CountBadge n={naoLidas} rotulo="notificações não lidas" /></span> : null}
              </span>
              <span className={s.navLabel}>{d.rotulo}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
