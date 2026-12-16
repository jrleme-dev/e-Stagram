import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ThemeSelect } from "@/components/shell/ThemeSelect";
import { InstalarApp } from "@/features/pwa/InstalarApp";
import { ExcluirConta } from "@/features/governanca/ExcluirConta";
import s from "@/features/governanca/governanca.module.css";
import { FormPerfil } from "@/features/perfil/FormPerfil";
import { FotoPerfil } from "@/features/perfil/FotoPerfil";
import { SecaoMfa } from "@/features/perfil/SecaoMfa";
import { PushConfig } from "@/features/push/PushConfig";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Preferências" };

export default async function ConfiguracoesPage() {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  const supabase = await criarClienteServidor();
  const [{ data: perfil }, { data: fatores }] = await Promise.all([
    supabase.from("perfil").select("nome, usuario, bio, cargo, setor, avatar_path").eq("id", eu.id).single(),
    supabase.auth.mfa.listFactors(),
  ]);
  const h2 = { fontSize: "var(--text-heading-md-size)", fontWeight: 600, marginBottom: "var(--space-3)" } as const;
  return (
    <Card>
      <h1 style={{ fontSize: "var(--text-heading-lg-size)", lineHeight: "var(--text-heading-lg-line)", fontWeight: 700, marginBottom: "var(--space-4)" }}>
        Preferências
      </h1>
      <section aria-labelledby="perfil-foto">
        <h2 id="perfil-foto" style={h2}>Foto de perfil</h2>
        <FotoPerfil nome={perfil?.nome ?? eu.nome} usuario={perfil?.usuario ?? eu.usuario} temFoto={Boolean(perfil?.avatar_path)} />
      </section>
      <section aria-labelledby="perfil-dados" style={{ marginTop: "var(--space-6)" }}>
        <h2 id="perfil-dados" style={h2}>Perfil</h2>
        <FormPerfil nome={perfil?.nome ?? eu.nome} usuario={perfil?.usuario ?? eu.usuario} bio={perfil?.bio ?? ""} cargo={perfil?.cargo ?? ""} setor={perfil?.setor ?? ""} />
      </section>
      <section aria-labelledby="notificacoes" style={{ marginTop: "var(--space-6)" }}>
        <h2 id="notificacoes" style={h2}>Notificações no aparelho</h2>
        <PushConfig />
      </section>
      <section aria-labelledby="mfa" style={{ marginTop: "var(--space-6)" }}>
        <h2 id="mfa" style={h2}>Verificação em duas etapas</h2>
        <SecaoMfa ativa={(fatores?.totp?.length ?? 0) > 0} admin={eu.papel === "admin"} />
      </section>
      <section aria-labelledby="aparencia" style={{ marginTop: "var(--space-6)" }}>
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
