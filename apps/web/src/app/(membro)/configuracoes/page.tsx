import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ThemeSelect } from "@/components/shell/ThemeSelect";
import { PreferenciaAnimacoes, PreferenciaFestivos } from "@/features/festivos/PreferenciaFestivos";
import { InstalarApp } from "@/features/pwa/InstalarApp";
import { ConfigPresenca } from "@/features/presenca/ConfigPresenca";
import { ExcluirConta } from "@/features/governanca/ExcluirConta";
import s from "@/features/governanca/governanca.module.css";
import { FormPerfil } from "@/features/perfil/FormPerfil";
import { FotoPerfil } from "@/features/perfil/FotoPerfil";
import { SecaoExpansivel } from "@/features/perfil/SecaoExpansivel";
import c from "@/features/perfil/config.module.css";
import { BotaoSair } from "@/features/push/BotaoSair";
import { SecaoMfa } from "@/features/perfil/SecaoMfa";
import { ConfigMensagens } from "@/features/mensagens/ConfigMensagens";
import { buscarConfiguracao } from "@/features/mensagens/dados";
import { PushConfig } from "@/features/push/PushConfig";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Preferências" };

export default async function ConfiguracoesPage() {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  const supabase = await criarClienteServidor();
  const [{ data: perfil }, { data: fatores }, { data: mostrar }] = await Promise.all([
    supabase.from("perfil").select("nome, usuario, bio, cargo, setor, avatar_path").eq("id", eu.id).single(),
    supabase.auth.mfa.listFactors(),
    supabase.rpc("minha_config_presenca"),
  ]);
  const mostrarPresenca = mostrar !== false;
  const msgConfig = await buscarConfiguracao().catch(() => ({ confirmarLeitura: true, bloqueados: [] }));
  return (
    <>
      <h1 className={c.paginaTitulo}>Preferências</h1>
      <Card>
        <h2 className={c.blocoTitulo}>Conta</h2>
        <div className={c.lista}>
          <SecaoExpansivel titulo="Foto de perfil">
            <FotoPerfil nome={perfil?.nome ?? eu.nome} usuario={perfil?.usuario ?? eu.usuario} temFoto={Boolean(perfil?.avatar_path)} />
          </SecaoExpansivel>
          <SecaoExpansivel titulo="Perfil">
            <FormPerfil nome={perfil?.nome ?? eu.nome} usuario={perfil?.usuario ?? eu.usuario} bio={perfil?.bio ?? ""} cargo={perfil?.cargo ?? ""} setor={perfil?.setor ?? ""} />
          </SecaoExpansivel>
        </div>
      </Card>
      <Card>
        <h2 className={c.blocoTitulo}>Privacidade e notificações</h2>
        <div className={c.lista}>
          <SecaoExpansivel titulo="Notificações no aparelho">
            <PushConfig />
          </SecaoExpansivel>
          <SecaoExpansivel titulo="Status online">
            <ConfigPresenca inicial={mostrarPresenca} />
          </SecaoExpansivel>
          <SecaoExpansivel titulo="Conversas e bloqueios">
            <ConfigMensagens confirmarLeitura={msgConfig.confirmarLeitura} bloqueados={msgConfig.bloqueados} />
          </SecaoExpansivel>
        </div>
      </Card>
      <Card>
        <h2 className={c.blocoTitulo}>Aparência e aplicativo</h2>
        <div className={c.lista}>
          <SecaoExpansivel titulo="Aparência">
            <ThemeSelect />
            <div style={{ marginTop: "var(--space-4)" }}><PreferenciaAnimacoes /></div>
          </SecaoExpansivel>
          <SecaoExpansivel titulo="Temas festivos">
            <PreferenciaFestivos />
          </SecaoExpansivel>
          <SecaoExpansivel titulo="Aplicativo">
            <InstalarApp />
          </SecaoExpansivel>
        </div>
      </Card>
      <Card>
        <h2 className={c.blocoTitulo}>Segurança</h2>
        <div className={c.lista}>
          <SecaoExpansivel titulo="Verificação em duas etapas">
            <SecaoMfa ativa={(fatores?.totp?.length ?? 0) > 0} admin={eu.papel === "admin"} />
          </SecaoExpansivel>
          <div className={c.acaoItem}>
            <BotaoSair className={c.acaoBotao} />
          </div>
        </div>
      </Card>
      <Card className={c.zonaPerigo}>
        <h2 className={c.blocoTitulo}>Zona de perigo</h2>
        <div className={c.lista}>
          <SecaoExpansivel titulo="Excluir minha conta" perigo>
            <div className={s.zona}>
              {eu.papel === "admin" ? (
                <p>Contas de administrador não são excluídas por aqui. Se precisar, fale com o operador do e-Stagram.</p>
              ) : (
                <>
                  <p>Apaga agora e de uma vez a sua conta, seus posts, comentários, curtidas, seguidores e arquivos. Não dá para desfazer.</p>
                  <div><ExcluirConta /></div>
                </>
              )}
            </div>
          </SecaoExpansivel>
        </div>
      </Card>
    </>
  );
}
