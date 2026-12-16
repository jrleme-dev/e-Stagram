import type { ReactNode } from "react";
import { IconChevronDown } from "@/components/ui";
import s from "./config.module.css";

type Props = { titulo: string; children: ReactNode; perigo?: boolean; abertaInicial?: boolean };

/**
 * Item de menu que abre e fecha ao ser selecionado. Usa <details>/<summary> nativos: funciona com teclado
 * (Enter e Espaço), leitor de tela anuncia expandido/recolhido e não depende de JavaScript. O atributo `name`
 * faz o navegador manter só um item aberto por vez; o conteúdo recolhido continua montado (não perde o que foi digitado).
 */
export function SecaoExpansivel({ titulo, children, perigo, abertaInicial }: Props) {
  return (
    <details className={s.item} name="preferencias" open={abertaInicial} data-perigo={perigo || undefined}>
      <summary className={s.resumo}>
        <h2 className={s.tituloItem}>{titulo}</h2>
        <IconChevronDown className={s.seta} size={20} />
      </summary>
      <div className={s.conteudo}>{children}</div>
    </details>
  );
}
