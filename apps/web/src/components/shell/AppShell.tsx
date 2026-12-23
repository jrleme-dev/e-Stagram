import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, CountBadge, IconCamera, IconChat, IconChevronRight, IconPlus, IconSearch, Logo } from "@/components/ui";
import { ProvedorNaoLidas } from "@/features/notificacoes/ContadorNaoLidas";
import { BadgeMensagens, IconeConversas, ProvedorMensagens } from "@/features/mensagens/ContadorMensagens";
import { SalvarIdentidade } from "@/features/jogo/SalvarIdentidade";
import { ProvedorPresenca } from "@/features/presenca/ProvedorPresenca";
import { BannerOffline } from "@/features/offline/BannerOffline";
import { ProvedorFestivo } from "@/features/festivos/ProvedorFestivo";
import type { Excecoes } from "@/lib/festivos";
import { AlternarTema } from "./AlternarTema";
import { Conteudo } from "./Conteudo";
import { MenuMais } from "./MenuMais";
import { NavLinks } from "./NavLinks";
import s from "./shell.module.css";

type Props = {
  children: ReactNode;
  painel?: ReactNode;
  painelFeed?: ReactNode;
  usuario: { nome: string; usuario?: string };
  naoLidas?: number;
  mensagensNaoLidas?: number;
  instantsRecebidos?: number;
  admin?: boolean;
  atualizarNaoLidas?: boolean;
  /** Quem é a conta e as exceções dos temas festivos (Administração). */
  festivos?: { uid: string; excecoes: Excecoes };
};

// UI-UX v2.0 §5: sidebar 248 px (≥1200), rail 80 px (768–1199) e barra inferior com cinco destinos (<768).
// Instants e Conversas são destinos permanentes (sem botões flutuantes); sugestões e problemas ficam em Preferências/Mais.
export function AppShell({ children, painel, painelFeed, usuario, naoLidas = 0, mensagensNaoLidas = 0, instantsRecebidos = 0, admin = false, atualizarNaoLidas = false, festivos }: Props) {
  return (
    <ProvedorFestivo uid={festivos?.uid ?? ""} excecoes={festivos?.excecoes ?? { desligadas: [], extras: [] }}>
    <ProvedorNaoLidas inicial={naoLidas} ativo={atualizarNaoLidas}>
    <ProvedorMensagens inicial={mensagensNaoLidas} ativo={atualizarNaoLidas}>
    <ProvedorPresenca ativo={atualizarNaoLidas}>
    <div className={s.shell}>
      {usuario.usuario ? <SalvarIdentidade usuario={usuario.usuario} nome={usuario.nome} /> : null}

      <aside className={s.sidebar} aria-label="Menu lateral">
        <Link href="/feed" className={s.brand} aria-label="e-Stagram, ir para o início"><Logo size={36} /></Link>
        <nav className={s.navGroup} aria-label="Principal"><NavLinks variante="principal" instants={instantsRecebidos} /></nav>
        <Link href="/publicar" className={`${s.button} ${s.primary} ${s.novoPost}`} data-ui="botao-primario">
          <IconPlus size={24} />
          <span className={s.label}>Nova publicação</span>
        </Link>
        <nav className={`${s.navGroup} ${s.navSecundario}`} aria-label="Preferências e suporte"><NavLinks variante="secundaria" admin={admin} /></nav>
        <div className={s.sidebarFim}>
          <Link href="/configuracoes" className={s.conta} aria-label={`Preferências da conta de ${usuario.nome}`}>
            <Avatar nome={usuario.nome} size={34} usuario={usuario.usuario} />
            <span className={`${s.label} ${s.contaTexto}`}>
              <strong>{usuario.nome}</strong>
              {usuario.usuario ? <small>@{usuario.usuario}</small> : null}
            </span>
            <span className={s.label}><IconChevronRight size={20} /></span>
          </Link>
        </div>
      </aside>

      <div className={s.workspace}>
        <header className={s.topbar} data-ui="topo">
          <Link href="/feed" className={s.brandTopo} aria-label="e-Stagram, ir para o início"><Logo size={32} /></Link>
          <form role="search" action="/pessoas" className={s.search} data-ui="busca">
            <label htmlFor="busca-pessoas" className="sr-only">Buscar por nome ou @usuário</label>
            <IconSearch size={20} />
            <input id="busca-pessoas" name="q" type="search" placeholder="Buscar pessoas" autoComplete="off" maxLength={40} />
          </form>
          <span className={s.espaco} />
          <div className={s.ferramentas}>
            <AlternarTema className={s.temaDesktop} />
            <span className={s.soMobile}>
              <Link href="/instants" prefetch={false} className={s.iconeTopo} aria-label="Instants" title="Instants"><IconCamera size={24} /><span className={s.seloTopo}><CountBadge n={instantsRecebidos} rotulo="Instants esperando" /></span></Link>
              <Link href="/mensagens" className={s.iconeTopo} aria-label="Conversas" title="Conversas"><IconeConversas className={s.icone}><IconChat size={24} /></IconeConversas><span className={s.seloTopo}><BadgeMensagens /></span></Link>
              <MenuMais admin={admin} />
            </span>
          </div>
        </header>
        <Conteudo painel={painel} painelFeed={painelFeed} topo={<BannerOffline />}>{children}</Conteudo>
      </div>

      <nav className={s.mobileNav} aria-label="Principal (mobile)" data-ui="barra-inferior"><NavLinks variante="inferior" /></nav>
    </div>
    </ProvedorPresenca>
    </ProvedorMensagens>
    </ProvedorNaoLidas>
    </ProvedorFestivo>
  );
}
