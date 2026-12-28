// Destinos de navegação (UI-UX v2.0 §5.2). Cada destino tem ícone e nome acessível em todas as larguras.
export type IconeNav = "home" | "users" | "camera" | "chat" | "bell" | "user" | "plus" | "settings" | "flag" | "shield" | "calendar" | "eventos" | "bolo";
export type Destino = { id: string; rotulo: string; href: string; icone: IconeNav; rotuloCurto?: string };

// Rail (768–1199) e sidebar (≥1200).
export const DESTINOS_PRINCIPAIS: Destino[] = [
  { id: "inicio", rotulo: "Início", href: "/feed", icone: "home" },
  { id: "agenda", rotulo: "Agenda", href: "/agenda", icone: "calendar" },
  { id: "eventos", rotulo: "Eventos", href: "/eventos", icone: "eventos" },
  { id: "pessoas", rotulo: "Pessoas", href: "/pessoas", icone: "users" },
  { id: "instants", rotulo: "Instants", href: "/instants", icone: "camera" },
  { id: "conversas", rotulo: "Conversas", href: "/mensagens", icone: "chat" },
  { id: "notificacoes", rotulo: "Notificações", href: "/notificacoes", icone: "bell" },
  { id: "perfil", rotulo: "Meu perfil", href: "/perfil", icone: "user" },
];

export const DESTINOS_SECUNDARIOS: Destino[] = [
  { id: "aniversarios", rotulo: "Aniversariantes do mês", href: "/aniversarios", icone: "bolo" },
  { id: "preferencias", rotulo: "Preferências", href: "/configuracoes", icone: "settings" },
  { id: "sugestoes", rotulo: "Sugestões e problemas", href: "/sugestoes", icone: "flag" },
];
export const DESTINO_ADMIN: Destino = { id: "admin", rotulo: "Administração", href: "/admin/denuncias", icone: "shield" };

// Mobile: cinco destinos na barra inferior; Instants, Conversas e Mais ficam no topo.
export const DESTINOS_MOBILE: Destino[] = [
  { id: "inicio", rotulo: "Início", href: "/feed", icone: "home" },
  { id: "pessoas", rotulo: "Pessoas", href: "/pessoas", icone: "users" },
  { id: "publicar", rotulo: "Publicar", href: "/publicar", icone: "plus" },
  { id: "notificacoes", rotulo: "Notificações", rotuloCurto: "Avisos", href: "/notificacoes", icone: "bell" },
  { id: "perfil", rotulo: "Meu perfil", rotuloCurto: "Perfil", href: "/perfil", icone: "user" },
];
