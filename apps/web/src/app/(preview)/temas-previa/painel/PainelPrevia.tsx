"use client";

import { useEffect, useState } from "react";
import { Button, Card, Dialog, IconSearch, Input, Logo } from "@/components/ui";
import { EnfeiteBotao } from "@/features/festivos/EnfeiteBotao";
import { atributosVisuais } from "@/lib/festivos-efeitos";
import { DATAS_FESTIVAS } from "@e-stagram/design-tokens/festivos.generated";
import s from "./previa-painel.module.css";

export type EstadoBotao = "ativo" | "desabilitado" | "carregando" | "confirmacao" | "destrutivo";
export type Props = {
  tema: string; modo: "claro" | "escuro"; tela: "feed" | "login"; etapa: "1" | "2"; deco: boolean; quieto: boolean; botao: EstadoBotao; replay: string;
};

/** Painel com os componentes reais e dados fictícios. Os atributos vão no <html> DESTE iframe (contexto isolado); nada é gravado. */
export function PainelPrevia({ tema, modo, tela, etapa, deco, quieto, botao, replay }: Props) {
  const chave = `${botao}:${replay}`;
  const [fechadoEm, setFechadoEm] = useState("");
  const dialogo = botao === "confirmacao" && fechadoEm !== chave;
  const [saudacaoFechada, setSaudacaoFechada] = useState(false);
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = modo === "escuro" ? "dark" : "light";
    const a = atributosVisuais({ paleta: tema === "padrao" ? null : tema, temaLigado: true, efeitosLigados: deco, etapa, quieto });
    if (a.festivo) r.dataset.festivo = a.festivo; else delete r.dataset.festivo;
    if (a.efeitos) r.dataset.efeitos = a.efeitos; else delete r.dataset.efeitos;
    if (a.quieto) r.dataset.quieto = ""; else delete r.dataset.quieto;
  }, [tema, modo, etapa, deco, quieto, replay]);

  const data = DATAS_FESTIVAS.find((d) => d.id === tema);
  const principal = botao === "destrutivo" ? (
    <Button variant="danger">Excluir</Button>
  ) : (
    <Button disabled={botao === "desabilitado"} loading={botao === "carregando"} block={tela === "login"}>
      {tela === "login" ? "Entrar" : "＋ Publicar"}<EnfeiteBotao />
    </Button>
  );

  return (
    <div className={s.tela}>
      <header className={s.topo} data-ui="topo">
        <span key={replay}><Logo size={28} /></span>
        {tela === "feed" ? (
          <form role="search" className={s.busca} data-ui="busca" onSubmit={(e) => e.preventDefault()}>
            <IconSearch size={20} />
            <input type="search" placeholder="Buscar" aria-label="Buscar no feed" />
          </form>
        ) : null}
      </header>
      {tela === "feed" ? (
        <>
          <main className={s.corpo}>
            <div className={s.linha}><h1>Feed</h1>{principal}</div>
            {data?.saudacao && data.banner && !saudacaoFechada ? (
              <div className={s.saudacao}><b>{data.saudacao}</b><Button variant="ghost" aria-label="Dispensar saudação" onClick={() => setSaudacaoFechada(true)}>×</Button></div>
            ) : null}
            <div className={s.par}>
              <section className={s.destaque} data-destaque="" aria-label="Agenda">
                <div data-reserva-motivo=""><span className={s.rotulo}>AGENDA</span></div>
                <p>Agenda diária</p><small>Núcleo · Hoje</small><a className={s.link} href="#">Ler edição →</a>
              </section>
              <section className={s.destaque} data-destaque="" aria-label="Evento">
                <div data-reserva-motivo=""><span className={s.rotulo}>EVENTO</span></div>
                <p>Café da equipe</p><small>Hoje · 9h30</small><a className={s.link} href="#">Ver evento →</a>
              </section>
            </div>
            <Card data-filete="">
              <p><strong>Marina Lopes</strong> · @marina · 5 min</p>
              <p>Bom dia, time! O café da manhã de hoje é no refeitório do 2º andar.</p>
            </Card>
            <Input label="Comentário" placeholder="Escreva aqui…" />
          </main>
          <nav className={s.barra} data-ui="barra-inferior" aria-label="Principal">
            <a href="#" aria-current="page">Início</a><a href="#">Agenda</a><a href="#">Conversas</a><a href="#">Perfil</a>
          </nav>
        </>
      ) : (
        <main className={s.corpo}>
          <Card className={s.acesso}>
            <h1>Bem-vindo de volta!</h1>
            <p>Entre para acompanhar as novidades da equipe.</p>
            <Input label="E-mail" type="email" defaultValue="membro@exemplo.com" readOnly />
            <Input label="Senha" type="password" defaultValue="exemplo" readOnly />
            {principal}
            <p style={{ color: "var(--text-secondary)" }}>Prévia com dados de exemplo. Nenhuma credencial é enviada.</p>
          </Card>
        </main>
      )}
      <Dialog aberto={dialogo} onFechar={() => setFechadoEm(chave)} titulo="Confirmar ação?" acoes={<Button onClick={() => setFechadoEm(chave)}>Confirmar</Button>}>
        <p>Simulação de confirmação.</p>
      </Dialog>
    </div>
  );
}
