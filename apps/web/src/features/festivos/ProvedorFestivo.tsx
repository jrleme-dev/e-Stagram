"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { festivoDoDia, hojeBrasilia, SEM_EXCECOES, type Excecoes, type FestivoDoDia } from "@/lib/festivos";
import { buscarExcecoesFestivas } from "./acoes";
import { aplicarAtributosVisuais, EVENTO_FESTIVO } from "./preferencia";

type Valor = { festivo: FestivoDoDia | null; uid: string };
const Contexto = createContext<Valor>({ festivo: null, uid: "" });
export const useFestivo = () => useContext(Contexto);

const A_CADA_MS = 60_000;
const RELER_EXCECOES_MS = 5 * 60_000;

/**
 * Mantém o tema festivo do dia (data de Brasília): aplica `data-festivo` em <html> (respeitando a preferência do aparelho),
 * recalcula à virada do dia e ao voltar à aba, e relê as exceções da Administração a cada 5 minutos com a aba aberta.
 */
/** `hojeFixo` só existe para as rotas de prévia (simular uma data); a área real nunca o passa. */
export function ProvedorFestivo({ uid, excecoes, children, hojeFixo }: { uid: string; excecoes: Excecoes; children: ReactNode; hojeFixo?: string }) {
  const [ex, setEx] = useState<Excecoes>(excecoes);
  // O servidor reenvia as exceções depois de uma ação da Administração (router.refresh): vale na hora, sem esperar a releitura de 5 minutos.
  const assinatura = JSON.stringify(excecoes);
  const [vista, setVista] = useState(assinatura);
  if (assinatura !== vista) { setVista(assinatura); setEx(excecoes); }
  const [festivo, setFestivo] = useState<FestivoDoDia | null>(() => festivoDoDia(hojeFixo ?? hojeBrasilia(), excecoes));

  useEffect(() => {
    function aplicar() {
      const f = festivoDoDia(hojeFixo ?? hojeBrasilia(), ex);
      setFestivo((a) => (a?.chave === f?.chave && a?.paleta === f?.paleta && a?.saudacao === f?.saudacao && a?.banner === f?.banner ? a : f));
      aplicarAtributosVisuais(f?.paleta ?? null);
    }
    aplicar();
    const t = setInterval(aplicar, A_CADA_MS);
    document.addEventListener("visibilitychange", aplicar);
    window.addEventListener(EVENTO_FESTIVO, aplicar);
    window.addEventListener("storage", aplicar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", aplicar); window.removeEventListener(EVENTO_FESTIVO, aplicar); window.removeEventListener("storage", aplicar); };
  }, [ex, hojeFixo]);

  useEffect(() => {
    let vivo = true;
    let ultima = Date.now();
    async function reler() {
      if (document.visibilityState !== "visible" || Date.now() - ultima < RELER_EXCECOES_MS) return;
      ultima = Date.now();
      const novas = await buscarExcecoesFestivas().catch(() => SEM_EXCECOES);
      if (vivo) setEx((a) => (JSON.stringify(a) === JSON.stringify(novas) ? a : novas));
    }
    const t = setInterval(reler, A_CADA_MS);
    document.addEventListener("visibilitychange", reler);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", reler); };
  }, []);

  return <Contexto.Provider value={{ festivo, uid }}>{children}</Contexto.Provider>;
}
