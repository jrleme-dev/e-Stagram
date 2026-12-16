import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ThemeSelect } from "@/components/shell/ThemeSelect";
import { InstalarApp } from "@/features/pwa/InstalarApp";
import { ExcluirConta } from "@/features/governanca/ExcluirConta";
import s from "@/features/governanca/governanca.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Preferências" };

export default async function ConfiguracoesPage() {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  return (
    <Card>
      <h1 style={{ fontSize: "var(--text-heading-lg-size)", lineHeight: "var(--text-heading-lg-line)", fontWeight: 700, marginBottom: "var(--space-4)" }}>
        Preferências
      </h1>
      <section aria-labelledby="aparencia">
        <h2 id="aparencia" style={{ fontSize: "var(--text-heading-md-size)", fontWeight: 600, marginBottom: "var(--space-3)" }}>Aparência</h2>
        <ThemeSelect />
      </section>
      <section aria-labelledby="aplicativo" style={{ marginTop: "var(--space-6)" }}>
        <h2 id="aplicativo" style={{ fontSize: "var(--text-heading-md-size)", fontWeight: 600, marginBottom: "var(--space-3)" }}>Aplicativo</h2>
        <InstalarApp />
      </section>
      <section aria-labelledby="excluir" className={s.zona} style={{ marginTop: "var(--space-6)" }}>
        <h2 id="excluir">Excluir minha conta</h2>
        {eu.papel === "admin" ? (
          <p>Contas de administrador não são excluídas por aqui. Se precisar, fale com o operador do e-Stagram.</p>
        ) : (
          <>
            <p>Apaga agora e de uma vez a sua conta, seus posts, comentários, curtidas, seguidores e arquivos. Não dá para desfazer.</p>
            <div><ExcluirConta /></div>
          </>
        )}
      </section>
    </Card>
  );
}
