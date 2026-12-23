// "Temas festivos": preferência só deste aparelho (padrão ligada). Guardado como "0" quando desligada.
import { CHAVE_EFEITOS_FESTIVO, CHAVE_PREFERENCIA_FESTIVO, CHAVE_REMOVER_ANIMACOES } from "@/lib/festivos";
import { atributosVisuais } from "@/lib/festivos-efeitos";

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

function lerChave(chave: string, esperado: string | null): string | null {
  try { return localStorage.getItem(chave) ?? esperado; } catch { return esperado; }
}
function gravar(chave: string, valor: string | null) {
  try { if (valor === null) localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch { /* vale só nesta sessão */ }
  ouvintes.forEach((cb) => cb());
  window.dispatchEvent(new Event(EVENTO_FESTIVO));
}

/** "Efeitos decorativos": padrão ligado; a escolha é preservada quando o tema fica desligado. */
export const lerEfeitos = () => lerChave(CHAVE_EFEITOS_FESTIVO, null) !== "0";
export const salvarEfeitos = (ligado: boolean) => gravar(CHAVE_EFEITOS_FESTIVO, ligado ? null : "0");
/** "Remover animações": padrão desligado. */
export const lerRemoverAnimacoes = () => lerChave(CHAVE_REMOVER_ANIMACOES, null) === "1";
export const salvarRemoverAnimacoes = (ligado: boolean) => gravar(CHAVE_REMOVER_ANIMACOES, ligado ? "1" : null);

// "Ver agora" (Administração > Temas): paleta só deste navegador, sem gravar nada. Vive aqui para o provedor do tema (que reaplica
// a cada minuto, ao voltar à aba e a cada mudança de preferência) respeitar a prévia em vez de apagá-la.
let previaPaleta: string | null = null;
export const lerPrevia = () => previaPaleta;
export function definirPrevia(paleta: string | null) {
  previaPaleta = paleta;
  ouvintes.forEach((cb) => cb());
  window.dispatchEvent(new Event(EVENTO_FESTIVO));
}

/** Aplica no <html> o estado visual: data-festivo (tema), data-efeitos (decoração; "2" = etapas 1 e 2) e data-quieto. A prévia vale mesmo com o tema desligado no aparelho. */
export function aplicarAtributosVisuais(paleta: string | null, raiz: HTMLElement = document.documentElement) {
  const a = atributosVisuais({ paleta: previaPaleta ?? paleta, temaLigado: previaPaleta !== null || lerAtivo(), efeitosLigados: lerEfeitos(), quieto: lerRemoverAnimacoes() });
  if (a.festivo) raiz.dataset.festivo = a.festivo; else delete raiz.dataset.festivo;
  if (a.efeitos) raiz.dataset.efeitos = a.efeitos; else delete raiz.dataset.efeitos;
  if (a.quieto) raiz.dataset.quieto = ""; else delete raiz.dataset.quieto;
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
