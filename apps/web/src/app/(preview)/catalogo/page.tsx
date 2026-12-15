import type { Metadata } from "next";
import {
  Avatar, Badge, Banner, Button, Card, CountBadge, EmptyState, ErrorState, IconBell, IconButton, IconHeart, IconHome,
  IconSearch, IconPlus, IconComment, IconUser, Input, Logo, Skeleton, Spinner,
} from "@/components/ui";
import { ThemeSelect } from "@/components/shell/ThemeSelect";
import { DemoInterativo } from "./DemoInterativo";
import s from "./catalogo.module.css";

export const metadata: Metadata = { title: "Catálogo de componentes" };

const CORES = [
  "bg-canvas", "bg-surface", "bg-raised", "text-primary", "text-secondary", "text-muted", "border-subtle", "border-control",
  "action-primary", "action-hover", "action-link", "focus-ring", "accent-info", "status-success", "status-warning", "status-error", "social-like",
];

function Secao({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={s.secao}>
      <h2 id={id} className={s.h2}>{titulo}</h2>
      {children}
    </section>
  );
}

export default function Catalogo() {
  return (
    <main id="conteudo" className={s.pagina}>
      <header className={s.cabeca}>
        <Logo size={40} />
        <h1 className={s.h1}>Catálogo de componentes e estados</h1>
        <p className={s.texto}>Fatia 1 (Design). Tokens semânticos, dois temas, dados fictícios. Prévia interna.</p>
        <ThemeSelect />
      </header>

      <Secao id="cores" titulo="Cores (tokens)">
        <ul className={s.cores}>
          {CORES.map((c) => (
            <li key={c} className={s.cor}>
              <span className={s.amostra} style={{ background: `var(--${c})` }} />
              <code>{c.replace("-", ".")}</code>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao id="tipo" titulo="Tipografia">
        <p style={{ fontSize: "var(--text-display-size)", lineHeight: "var(--text-display-line)", fontWeight: 700 }}>Display 32/40</p>
        <p style={{ fontSize: "var(--text-heading-lg-size)", lineHeight: "var(--text-heading-lg-line)", fontWeight: 700 }}>Heading lg 24/32</p>
        <p style={{ fontSize: "var(--text-heading-md-size)", lineHeight: "var(--text-heading-md-line)", fontWeight: 600 }}>Heading md 20/28</p>
        <p>Body 16/24. Texto de posts e formulários, com acentuação: ação, coração, é, ü.</p>
        <p style={{ fontSize: "var(--text-body-sm-size)", lineHeight: "var(--text-body-sm-line)" }}>Body sm 14/20</p>
        <p style={{ fontSize: "var(--text-caption-size)", lineHeight: "var(--text-caption-line)" }}>Caption 12/16</p>
      </Secao>

      <Secao id="botoes" titulo="Botões">
        <div className={s.linha}>
          <Button>Primário</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Perigo</Button>
          <Button disabled>Desabilitado</Button>
          <Button loading>Carregando</Button>
        </div>
        <div className={s.linha}>
          <IconButton label="Início" icon={<IconHome />} />
          <IconButton label="Buscar" icon={<IconSearch />} />
          <IconButton label="Curtir" icon={<IconHeart />} pressed />
          <IconButton label="Comentar" icon={<IconComment />} />
          <IconButton label="Novo" icon={<IconPlus />} />
          <IconButton label="Perfil" icon={<IconUser />} disabled />
        </div>
      </Secao>

      <Secao id="campos" titulo="Campos">
        <div className={s.colunas}>
          <Input label="E-mail" type="email" placeholder="voce@exemplo.com" hint="Usado só para entrar." />
          <Input label="@usuario" defaultValue="Ana Prado" error="Use letras minúsculas, números e _." />
          <Input label="Desabilitado" disabled defaultValue="Indisponível" />
        </div>
      </Secao>

      <Secao id="identidade" titulo="Avatar, selos e cartão">
        <div className={s.linha}>
          {[32, 40, 48, 80, 96].map((n) => <Avatar key={n} nome="Ana Prado" size={n as 32} />)}
        </div>
        <div className={s.linha}>
          <Badge>Neutro</Badge>
          <Badge tom="info">Info</Badge>
          <Badge tom="success">Resolvida</Badge>
          <Badge tom="warning">Pendente</Badge>
          <Badge tom="error">Erro</Badge>
          <span className={s.linha}><IconBell /> <CountBadge n={3} rotulo="notificações não lidas" /> <CountBadge n={120} rotulo="notificações não lidas" /></span>
        </div>
        <Card>Cartão: superfície, borda sutil, raio 16.</Card>
      </Secao>

      <Secao id="interativos" titulo="Abas, diálogo, sheet, toast e carregamento">
        <DemoInterativo />
      </Secao>

      <Secao id="estados" titulo="Estados">
        <Card>
          <div style={{ display: "grid", gap: 12 }} aria-busy="true">
            <div className={s.linha}><Skeleton width={40} height={40} radius={999} /><Skeleton width="50%" height={16} /></div>
            <Skeleton height={16} /><Skeleton width="80%" height={16} />
            <span className={s.linha}><Spinner label="Carregando" /> Carregando</span>
          </div>
        </Card>
        <Card><EmptyState titulo="Nada por aqui ainda" texto="Siga pessoas ou veja o feed geral." acao={<Button variant="secondary">Ver feed geral</Button>} /></Card>
        <Card><ErrorState acao={<Button variant="secondary">Tentar novamente</Button>} /></Card>
        <Banner tom="offline">Você está offline. Exibindo o último feed salvo.</Banner>
        <Banner>Perfis são visíveis aos membros do grupo.</Banner>
        <Banner tom="warning">Você atingiu o limite de publicações por hora. Tente de novo mais tarde.</Banner>
      </Secao>
    </main>
  );
}
