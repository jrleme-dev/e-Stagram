// Modelo único (puro e testável) do estado visual festivo do ticket 51e. A web aplica o resultado como atributos do <html>
// (data-festivo, data-efeitos, data-quieto) e o CSS (app/festivos-efeitos.css) desenha as partes; a prévia usa o mesmo modelo.
import { estadoVisual } from "./festivos.ts";

export type Etapa = "1" | "2";
export type Tela = "feed" | "login";
export type EstadoBotao = "ativo" | "desabilitado" | "carregando" | "confirmacao" | "destrutivo";

export type EntradaVisual = { paleta: string | null; temaLigado: boolean; efeitosLigados: boolean; etapa?: Etapa; quieto?: boolean };
export type AtributosVisuais = { festivo: string | null; efeitos: Etapa | null; quieto: boolean };

/** Atributos do <html>. Sem tema efetivo não há data-festivo nem data-efeitos (a escolha de efeitos fica guardada). */
export function atributosVisuais(e: EntradaVisual): AtributosVisuais {
  const { tema, decoracao } = estadoVisual(e.paleta !== null, e.temaLigado, e.efeitosLigados);
  return { festivo: tema ? e.paleta : null, efeitos: decoracao ? (e.etapa ?? "2") : null, quieto: e.quieto ?? false };
}

// Datas sem motivo nos cartões (Q8) e datas com faixa superior (Q6).
const SEM_MOTIVO = new Set(["trabalhador", "junina"]);
const COM_FAIXA = new Set(["natal", "criancas", "junina"]);

export type Partes = { cores: boolean; filete: boolean; enfeite: boolean; motivo: boolean; faixa: boolean; brilho: boolean };

/** O que aparece em cada situação. `brilho` = o único movimento automático (2 ciclos de 1.050 ms no ornamento do topo). */
export function partesVisiveis(a: AtributosVisuais, tela: Tela, botao: EstadoBotao): Partes {
  const decor = a.efeitos !== null;
  const etapa2 = a.efeitos === "2";
  return {
    cores: a.festivo !== null,
    filete: decor,
    // Um enfeite só, na ação prioritária da tela e apenas com o botão ativo (nunca desabilitado, carregando, em confirmação ou destrutivo).
    enfeite: decor && botao === "ativo",
    motivo: etapa2 && tela === "feed" && a.festivo !== null && !SEM_MOTIVO.has(a.festivo),
    faixa: etapa2 && a.festivo !== null && COM_FAIXA.has(a.festivo),
    brilho: etapa2 && !a.quieto,
  };
}
