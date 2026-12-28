"use client";

import { useId } from "react";
import { Avatar, Card } from "@/components/ui";
import { GrafismoTema, IconeSelo, MotivoTema } from "./ArteTema";
import { TemaAnimado } from "./TemaAnimado";
import { TEMAS_POST, TETO_TEMA_POST, temaPorId } from "./catalogo";
import t from "./temas.module.css";

type Props = {
  /** Tema escolhido (id) ou null para "Nenhum". */
  valor: string | null;
  aoMudar: (id: string | null) => void;
  desabilitado?: boolean;
  /** Motivo exibido quando desabilitado (ex.: post com enquete não leva tema). */
  motivoDesabilitado?: string;
  nome?: string;
  texto?: string;
};

// Escolha opcional do tema do post. Rótulos sempre em texto (nunca só cor ou ícone). O teto de aplicações é do banco;
// aqui só se avisa. A prévia usa o mesmo cartão do feed (trocar de tema repete a animação).
export function SeletorTema({ valor, aoMudar, desabilitado = false, motivoDesabilitado, nome = "Você", texto = "" }: Props) {
  const grupo = useId();
  const escolhido = temaPorId(valor);
  return (
    <fieldset className={t.seletor} disabled={desabilitado}>
      <legend>Tema (opcional)</legend>
      <div className={t.chips}>
        <label className={t.chip}>
          <input type="radio" name={grupo} checked={escolhido === undefined} onChange={() => aoMudar(null)} />
          <span>Nenhum</span>
        </label>
        {TEMAS_POST.map((x) => (
          <label key={x.id} className={t.chip} data-tema-post={x.id} data-tema="">
            <input type="radio" name={grupo} checked={valor === x.id} onChange={() => aoMudar(x.id)} />
            <span><IconeSelo id={x.id} />{x.nome}</span>
          </label>
        ))}
      </div>
      <p className={t.dica} id={`${grupo}-dica`}>
        {desabilitado && motivoDesabilitado ? motivoDesabilitado : `Você pode aplicar até ${TETO_TEMA_POST.aplicacoes} temas a cada ${TETO_TEMA_POST.horas} horas. O tema dá destaque ao cartão; a sua foto continua inteira.`}
      </p>
      {escolhido ? (
        <div className={t.previa} aria-label={`Prévia do cartão com o tema ${escolhido.nome}`} role="group">
          <TemaAnimado key={escolhido.id} id={escolhido.id} ja>
            <Card className={t.cartao} data-so-texto="">
              <GrafismoTema id={escolhido.id} />
              <div className={t.topo}>
                <div className={t.esq}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <Avatar nome={nome} size={40} />
                    <strong>{nome}</strong>
                  </div>
                  <span className={t.selo}><IconeSelo id={escolhido.id} />{escolhido.nome}</span>
                </div>
                <MotivoTema id={escolhido.id} />
              </div>
              <p className={`${t.previaTexto} ${t.corpo}`}>{texto.trim() || "Seu texto aparece aqui."}</p>
            </Card>
          </TemaAnimado>
        </div>
      ) : null}
    </fieldset>
  );
}
