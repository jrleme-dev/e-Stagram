"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { IconX } from "@/components/ui";
import { ARTES } from "@e-stagram/design-tokens/festivos-arte.generated";
import { chaveDispensa } from "@/lib/festivos";
import { IlustracaoFaixa } from "./ArteSvg";
import { CORES_FAIXA } from "./cores-faixa";
import { assinarAtivo, assinarDispensa, lerAtivo, lerDispensada, salvarDispensada } from "./preferencia";
import { useFestivo } from "./ProvedorFestivo";
import s from "./festivos.module.css";

const NOME_EMPRESA = "GRUPO CRIAR";

/** Faixa de saudação do feed: dispensável por conta, data e ano; "Mostrar saudação" a restaura. Sem faixa, não renderiza nada. */
export function FaixaFestiva() {
  const { festivo, uid } = useFestivo();
  const chave = festivo && uid ? chaveDispensa(uid, festivo) : "";
  // No servidor o estado é "oculto" (a preferência e a dispensa só existem no aparelho): evita erro de hidratação.
  const ativo = useSyncExternalStore(assinarAtivo, lerAtivo, () => false);
  const dispensada = useSyncExternalStore(assinarDispensa, () => (chave ? lerDispensada(chave) : false), () => true);
  if (!festivo || !festivo.banner || !festivo.saudacao || !ativo) return null;

  if (dispensada) {
    return (
      <button type="button" className={s.restaurar} onClick={() => salvarDispensada(chave, false)}>
        Mostrar saudação de {festivo.nome}
      </button>
    );
  }
  const arte = ARTES[festivo.paleta];
  const estilo = {
    "--faixa-inicio": CORES_FAIXA.inicio, "--faixa-texto": CORES_FAIXA.texto, "--faixa-apoio": CORES_FAIXA.apoio, "--faixa-botao": CORES_FAIXA.botao,
    "--faixa-noite": arte?.noite ?? CORES_FAIXA.inicio, "--faixa-ouro": arte?.ouro ?? CORES_FAIXA.texto,
  } as CSSProperties;
  return (
    <section className={s.faixa} style={estilo} aria-label={`Saudação: ${festivo.nome}`}>
      <b className={s.eyebrow}>{NOME_EMPRESA}</b>
      <h2 className={s.titulo}>{festivo.saudacao}</h2>
      {festivo.apoio ? <small className={s.apoio}>{festivo.apoio}</small> : null}
      <IlustracaoFaixa paleta={festivo.paleta} />
      <button type="button" className={s.fechar} aria-label="Dispensar saudação" onClick={() => salvarDispensada(chave, true)}>
        <IconX size={24} />
      </button>
    </section>
  );
}
