// Script inline (sem dado do usuário) que o layout da área logada e o da Administração emitem logo no início do <body>: ajusta o
// tema festivo ANTES da primeira pintura, já com as exceções da Administração e a preferência deste aparelho. Sem ele o servidor
// (que só conhece o calendário do código) pintaria o tema desligado por um instante a cada carregamento.
import { IDS_FESTIVOS } from "@e-stagram/design-tokens/festivos.generated";
import { CHAVE_EFEITOS_FESTIVO, CHAVE_PREFERENCIA_FESTIVO } from "./festivos.ts";

/** `paleta` só entra no script se for uma das paletas aprovadas; qualquer outra coisa vira "sem tema". */
export function scriptFestivo(paleta: string | null): string {
  const p = paleta !== null && (IDS_FESTIVOS as readonly string[]).includes(paleta) ? JSON.stringify(paleta) : "null";
  return `try{var r=document.documentElement,p=${p};if(p===null||localStorage.getItem("${CHAVE_PREFERENCIA_FESTIVO}")==="0"){delete r.dataset.festivo;delete r.dataset.efeitos}else{r.dataset.festivo=p;if(localStorage.getItem("${CHAVE_EFEITOS_FESTIVO}")==="0")delete r.dataset.efeitos;else r.dataset.efeitos="2"}}catch(e){}`;
}
