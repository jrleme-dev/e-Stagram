"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import s from "./ui.module.css";
import { IconCheck } from "./icons";

type Ctx = { avisar: (mensagem: string) => void };
const ToastCtx = createContext<Ctx>({ avisar: () => {} });
export const useToast = () => useContext(ToastCtx);

// Região aria-live polida: cada aviso é anunciado uma vez. Some sozinho após 3,6 s (spec V2 §4.3); erros importantes ficam inline no formulário.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<Array<{ id: number; texto: string }>>([]);
  const prox = useRef(0);

  const avisar = useCallback((texto: string) => {
    const id = prox.current++;
    setItens((l) => [...l.slice(-2), { id, texto }]);
    setTimeout(() => setItens((l) => l.filter((x) => x.id !== id)), 3600);
  }, []);

  return (
    <ToastCtx.Provider value={{ avisar }}>
      {children}
      <div className={s.toasts} role="status" aria-live="polite">
        {itens.map((t) => (
          <div key={t.id} className={s.toast}>
            <IconCheck size={20} />
            <span>{t.texto}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
