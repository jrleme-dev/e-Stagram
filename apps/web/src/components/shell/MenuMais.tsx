"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog, IconBolo, IconButton, IconCalendar, IconCalendarStar, IconChevronRight, IconFlag, IconMore, IconSettings, IconShield } from "@/components/ui";
import { ThemeSelect } from "./ThemeSelect";
import s from "./shell.module.css";

// "Mais" (mobile): preferências, sugestões e problemas e, só para administradores, a administração.
// Esconder o link no cliente não dá permissão: cada página de admin confirma papel e 2FA no servidor.
export function MenuMais({ admin }: { admin: boolean }) {
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  const itens = [
    { href: "/agenda", rotulo: "Agenda", icone: <IconCalendar size={24} /> },
    { href: "/eventos", rotulo: "Eventos", icone: <IconCalendarStar size={24} /> },
    { href: "/aniversarios", rotulo: "Aniversariantes do mês", icone: <IconBolo size={24} /> },
    { href: "/configuracoes", rotulo: "Preferências", icone: <IconSettings size={24} /> },
    { href: "/sugestoes", rotulo: "Sugestões e problemas", icone: <IconFlag size={24} /> },
    ...(admin ? [{ href: "/admin/denuncias", rotulo: "Administração", icone: <IconShield size={24} /> }] : []),
  ];
  return (
    <>
      <IconButton label="Mais opções" icon={<IconMore size={24} />} onClick={() => setAberto(true)} />
      <Dialog aberto={aberto} onFechar={fechar} titulo="Mais opções" variante="sheet">
        <nav className={s.maisLista} aria-label="Mais opções">
          {itens.map((i) => (
            <Link key={i.href} href={i.href} className={s.navLink} onClick={fechar}>
              {i.icone}
              <span className={s.label}>{i.rotulo}</span>
              <IconChevronRight size={20} />
            </Link>
          ))}
        </nav>
        <div className={s.maisTema}>
          <p className={s.maisTitulo}>Aparência</p>
          <ThemeSelect />
        </div>
      </Dialog>
    </>
  );
}
