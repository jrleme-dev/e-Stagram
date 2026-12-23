// Preferência de tema guardada só no aparelho. Valores aceitos: "claro" | "escuro" | "sistema".
export const CHAVE_TEMA = "estagram-tema";
export type PreferenciaTema = "claro" | "escuro" | "sistema";

export function lerPreferencia(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CHAVE_TEMA);
    return v === "claro" || v === "escuro" ? v : "sistema";
  } catch {
    return "sistema";
  }
}

export function aplicarTema(pref: PreferenciaTema) {
  const raiz = document.documentElement;
  if (pref === "claro") raiz.dataset.theme = "light";
  else if (pref === "escuro") raiz.dataset.theme = "dark";
  else delete raiz.dataset.theme;
}

export function salvarPreferencia(pref: PreferenciaTema) {
  try {
    if (pref === "sistema") localStorage.removeItem(CHAVE_TEMA);
    else localStorage.setItem(CHAVE_TEMA, pref);
  } catch {
    /* armazenamento indisponível: vale só nesta sessão */
  }
  aplicarTema(pref);
}

// Script constante (sem dado do usuário) executado antes da primeira pintura para evitar flash de tema.
// Também remove o tema festivo (data-festivo vem do servidor) quando a pessoa o desligou neste aparelho ("0").
export const SCRIPT_TEMA = `try{var t=localStorage.getItem("${CHAVE_TEMA}");if(t==="claro")document.documentElement.dataset.theme="light";else if(t==="escuro")document.documentElement.dataset.theme="dark";var r=document.documentElement;if(localStorage.getItem("estagram-festivo")==="0"){delete r.dataset.festivo;delete r.dataset.efeitos;}else if(localStorage.getItem("estagram-festivo-efeitos")==="0")delete r.dataset.efeitos;if(localStorage.getItem("estagram-quieto")==="1")r.dataset.quieto="";}catch(e){}`;
