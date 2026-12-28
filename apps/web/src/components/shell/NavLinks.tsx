"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CountBadge, IconBell, IconBolo, IconCalendar, IconCalendarStar, IconCamera, IconChat, IconFlag, IconHome, IconPlus, IconSettings, IconShield, IconUser, IconUsers,
} from "@/components/ui";
import { BadgeMensagens, IconeConversas } from "@/features/mensagens/ContadorMensagens";
import { BadgeNaoLidas } from "@/features/notificacoes/ContadorNaoLidas";
import { DESTINOS_MOBILE, DESTINOS_PRINCIPAIS, DESTINOS_SECUNDARIOS, DESTINO_ADMIN, type Destino, type IconeNav } from "./nav";
import s from "./shell.module.css";

const ICONES: Record<IconeNav, typeof IconHome> = {
  home: IconHome, users: IconUsers, camera: IconCamera, chat: IconChat, bell: IconBell, user: IconUser, plus: IconPlus,
  settings: IconSettings, flag: IconFlag, shield: IconShield, calendar: IconCalendar, eventos: IconCalendarStar, bolo: IconBolo,
};

function ativo(caminho: string, href: string) {
  return caminho === href || caminho.startsWith(`${href}/`);
}

function Selo({ id, instants }: { id: string; instants: number }) {
  if (id === "notificacoes") return <BadgeNaoLidas />;
  if (id === "conversas") return <BadgeMensagens />;
  if (id === "instants") return <CountBadge n={instants} rotulo="Instants esperando" />;
  return null;
}

function Item({ d, caminho, instants, mobile }: { d: Destino; caminho: string; instants: number; mobile: boolean }) {
  const Icone = ICONES[d.icone];
  const rotulo = mobile ? (d.rotuloCurto ?? d.rotulo) : d.rotulo;
  return (
    <Link href={d.href} className={`${s.navLink} ${d.id === "publicar" ? s.criar : ""}`} aria-current={ativo(caminho, d.href) ? "page" : undefined} title={d.rotulo}
      // Os Instants só são consumidos por ação voluntária (ver CartaoInstants); navegar até a lista nunca consome.
      prefetch={d.id === "instants" ? false : undefined}>
      {d.id === "conversas" ? <IconeConversas className={s.icone}><Icone size={24} /></IconeConversas> : <Icone size={24} />}
      <span className={s.label}>{rotulo}</span>
      <span className={s.selo}><Selo id={d.id} instants={instants} /></span>
    </Link>
  );
}

export function NavLinks({ variante, instants = 0, admin = false }: { variante: "principal" | "secundaria" | "inferior"; instants?: number; admin?: boolean }) {
  const caminho = usePathname();
  const lista = variante === "principal" ? DESTINOS_PRINCIPAIS : variante === "inferior" ? DESTINOS_MOBILE : admin ? [...DESTINOS_SECUNDARIOS, DESTINO_ADMIN] : DESTINOS_SECUNDARIOS;
  return (
    <>
      {lista.map((d) => <Item key={d.id} d={d} caminho={caminho} instants={instants} mobile={variante === "inferior"} />)}
    </>
  );
}
