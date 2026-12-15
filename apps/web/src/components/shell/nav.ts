// Destinos de navegação (spec §4). Mobile: Início, Pessoas, Publicar, Notificações, Perfil.
export const DESTINOS = [
  { id: "inicio", rotulo: "Início", href: "/feed", icone: "home" },
  { id: "pessoas", rotulo: "Pessoas", href: "/pessoas", icone: "users" },
  { id: "publicar", rotulo: "Publicar", href: "/publicar", icone: "plus" },
  { id: "notificacoes", rotulo: "Notificações", href: "/notificacoes", icone: "bell" },
  { id: "perfil", rotulo: "Perfil", href: "/perfil", icone: "user" },
] as const;
export type Destino = (typeof DESTINOS)[number];
