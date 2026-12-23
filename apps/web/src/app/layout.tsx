import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/inter";
import "./globals.css";
import { RegistrarSW } from "@/features/pwa/RegistrarSW";
import { festivoDoDia, hojeBrasilia } from "@/lib/festivos";
import { SCRIPT_TEMA } from "@/lib/tema";

export const metadata: Metadata = {
  title: { default: "e-Stagram", template: "%s · e-Stagram" },
  description: "Rede social fechada, só por convite.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "e-Stagram", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F6FA" },
    { media: "(prefers-color-scheme: dark)", color: "#10111A" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Lê o nonce da CSP definido no proxy; isso também torna todas as páginas dinâmicas (necessário para o nonce).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Tema festivo pelo calendário do código (data de Brasília). A área logada aplica as exceções da Administração depois;
  // o login usa só este calendário. O script do <head> remove o atributo se a pessoa desligou os temas neste aparelho.
  const festivo = festivoDoDia(hojeBrasilia())?.paleta;
  return (
    <html lang="pt-BR" data-festivo={festivo} data-efeitos={festivo ? "2" : undefined} suppressHydrationWarning>
      <head>
        {/* Constante estática, sem dado do usuário; coberta pelo nonce da CSP. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        <a className="skip-link" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
