import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, IconBell, IconMail, IconPlus, IconSearch, Logo } from "@/components/ui";
import { BadgeNaoLidas, ProvedorNaoLidas } from "@/features/notificacoes/ContadorNaoLidas";
import { BadgeMensagens, ProvedorMensagens } from "@/features/mensagens/ContadorMensagens";
import { SalvarIdentidade } from "@/features/jogo/SalvarIdentidade";
import { BotaoFeedback } from "@/features/feedback/BotaoFeedback";
import { ProvedorPresenca } from "@/features/presenca/ProvedorPresenca";
import { BannerOffline } from "@/features/offline/BannerOffline";
import { NavLinks } from "./NavLinks";
import s from "./shell.module.css";

type Props = { children: ReactNode; painel?: ReactNode; usuario: { nome: string; usuario?: string }; naoLidas?: number; mensagensNaoLidas?: number; admin?: boolean; atualizarNaoLidas?: boolean };

// Composição muda por largura; o modelo mental e a ordem do conteúdo não mudam (spec §4).
export function AppShell({ children, painel, usuario, naoLidas = 0, mensagensNaoLidas = 0, admin = false, atualizarNaoLidas = false }: Props) {
  return (
    <ProvedorNaoLidas inicial={naoLidas} ativo={atualizarNaoLidas}>
    <ProvedorMensagens inicial={mensagensNaoLidas} ativo={atualizarNaoLidas}>
    <ProvedorPresenca ativo={atualizarNaoLidas}>
    <div className={s.root}>
      {usuario.usuario ? <SalvarIdentidade usuario={usuario.usuario} nome={usuario.nome} /> : null}
      <header className={s.top}>
        <Link href="/feed" className={s.brand} aria-label="e-Stagram, ir para o início">
          <Logo size={32} />
        </Link>
        <form role="search" action="/pessoas" className={s.search}>
          <label htmlFor="busca-pessoas" className="sr-only">Buscar por nome ou @usuário</label>
          <IconSearch size={20} />
          <input id="busca-pessoas" name="q" type="search" placeholder="Buscar por nome ou @usuário" autoComplete="off" maxLength={40} />
        </form>
        <div className={s.topActions}>
          <Link href="/mensagens" className={s.msgLink}>
            <IconMail size={24} />
            <span className="sr-only">Mensagens</span>
            <span className={s.bellBadge}><BadgeMensagens /></span>
          </Link>
          <Link href="/notificacoes" className={s.bell}>
            <IconBell size={24} />
            <span className="sr-only">Notificações</span>
            <span className={s.bellBadge}><BadgeNaoLidas /></span>
          </Link>
          <Link href="/configuracoes" className={s.avatarLink}>
            <Avatar nome={usuario.nome} size={40} usuario={usuario.usuario} />
            <span className="sr-only">Preferências da conta</span>
          </Link>
        </div>
      </header>

      <div className={s.body}>
        <nav className={s.side} aria-label="Principal">
          <NavLinks variante="lateral" />
          <Link href="/publicar" className={s.newPost}>
            <IconPlus size={20} />
            <span>Novo post</span>
          </Link>
          <Link href="/mensagens" className={s.sideLink}>Mensagens</Link>
          <Link href="/configuracoes" className={s.sideLink}>Preferências</Link>
          {admin ? <Link href="/admin/denuncias" className={s.sideLink}>Administração</Link> : null}
        </nav>

        <main id="conteudo" className={s.main} tabIndex={-1}>
          <BannerOffline />
          {children}
        </main>

        {painel ? <aside className={s.panel} aria-label="Contexto">{painel}</aside> : null}
      </div>

      <nav className={s.bottom} aria-label="Principal (mobile)">
        <NavLinks variante="inferior" />
      </nav>
      <BotaoFeedback />
    </div>
    </ProvedorPresenca>
    </ProvedorMensagens>
    </ProvedorNaoLidas>
  );
}
