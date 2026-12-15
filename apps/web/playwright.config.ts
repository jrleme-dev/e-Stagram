import { defineConfig } from "@playwright/test";

// E2E contra um servidor já em execução (npm run build && npm start) e o Supabase dev real.
// Variáveis: E2E_BASE_URL (padrão http://localhost:3100), E2E_TOKEN e E2E_EMAIL (convite de teste criado no banco).
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    channel: process.env.E2E_CHANNEL || undefined,
    locale: "pt-BR",
  },
});
