// "Temas festivos": preferência só deste aparelho (padrão ligada). Guardado como "0" quando desligada.
import { CHAVE_PREFERENCIA_FESTIVO } from "@/lib/festivos";

export const EVENTO_FESTIVO = "estagram-festivo-mudou";
const ouvintes = new Set<() => void>();

export function lerAtivo(): boolean {
  try { return localStorage.getItem(CHAVE_PREFERENCIA_FESTIVO) !== "0"; } catch { return true; }
}

export function salvarAtivo(ativo: boolean) {
  try {
    if (ativo) localStorage.removeItem(CHAVE_PREFERENCIA_FESTIVO);
    else localStorage.setItem(CHAVE_PREFERENCIA_FESTIVO, "0");
  } catch { /* armazenamento indisponível: vale só nesta sessão */ }
  ouvintes.forEach((cb) => cb());
  window.dispatchEvent(new Event(EVENTO_FESTIVO));
}

export function assinarAtivo(cb: () => void) {
  ouvintes.add(cb);
  window.addEventListener("storage", cb);
  return () => { ouvintes.delete(cb); window.removeEventListener("storage", cb); };
}

// Dispensa da faixa: por conta, data e ano de início (a chave vem de chaveDispensa).
const dispensas = new Set<() => void>();
export const lerDispensada = (chave: string) => { try { return localStorage.getItem(chave) === "1"; } catch { return false; } };
export function salvarDispensada(chave: string, valor: boolean) {
  try { if (valor) localStorage.setItem(chave, "1"); else localStorage.removeItem(chave); } catch { /* vale só nesta sessão */ }
  dispensas.forEach((cb) => cb());
}
export function assinarDispensa(cb: () => void) {
  dispensas.add(cb);
  window.addEventListener("storage", cb);
  return () => { dispensas.delete(cb); window.removeEventListener("storage", cb); };
}
