// Controlador da sala versus: junta o motor (versus.ts), o protocolo validado (protocolo.ts) e um transporte qualquer.
// O transporte é uma interface: em produção é o Supabase Realtime (transporteRealtime.ts); nos testes, um relé em memória.
// Regra de autoridade: o host (presença mais antiga) roda a simulação e publica o estado; os outros só enviam comandos.
import {
  EVENTO_COMANDO, EVENTO_ESTADO, INTERVALO_ESTADO_MS, apelidoPadrao, criarLimitador, criarSnapshot, eleitoHost, estadoDeSnapshot,
  lerComando, lerPresencas, lerSnapshot, type Presenca, type Snapshot,
} from "./protocolo.ts";
import { criarSala, definirDirecao, entrar, passo, sair, soltarBomba, type Estado } from "./versus.ts";

export type StatusRede = "conectando" | "ok" | "erro";

export interface Transporte {
  /** Entra no canal anunciando a própria presença. */
  entrar(eu: Presenca): void;
  enviar(evento: string, carga: unknown): void;
  sair(): void;
  aoMudarPresencas(cb: (bruto: unknown) => void): void;
  aoReceber(cb: (evento: string, carga: unknown) => void): void;
  aoMudarStatus(cb: (s: StatusRede) => void): void;
}

export type OpcoesSala = { id: string; apelido: string; transporte: Transporte; agora: () => number; sorteio?: () => number };

export type Sala = {
  readonly id: string;
  estado(): Estado;
  souHost(): boolean;
  presencas(): Presenca[];
  status(): StatusRede;
  comando(dx: number, dy: number, bomba?: boolean): void;
  /** Avança o relógio da sala; chamar uma vez por quadro. */
  tick(dtMs: number): void;
  encerrar(): void;
};

const DT_MAX_MS = 100; // aba em segundo plano: não "teleporta" a simulação

export function abrirSala(op: OpcoesSala): Sala {
  const { id, transporte, agora } = op;
  const sorteio = op.sorteio ?? Math.random;
  const entrouEm = agora();
  let estado: Estado = criarSala(sorteio);
  let lista: Presenca[] = [];
  let host: string | null = null;
  let status: StatusRede = "conectando";
  let ultimoSnap: Snapshot | null = null;
  let ultimoN = -1;
  let ultimoHost: string | null = null;
  let proximoEnvioMs = 0;
  let n = 0;
  const limite = criarLimitador();

  const souHost = () => host === id;

  // Mantém a lista de jogadores do estado igual à de presenças (só o host mexe nisso).
  function sincronizarJogadores(): void {
    const ids = new Set(lista.map((p) => p.id));
    for (const j of [...estado.jogadores]) if (!ids.has(j.id)) sair(estado, j.id);
    for (const p of lista) entrar(estado, p.id, p.apelido);
  }

  function aoMudarPresencas(bruto: unknown): void {
    lista = lerPresencas(bruto);
    const novo = eleitoHost(lista);
    const eraHost = souHost();
    host = novo;
    if (souHost() && !eraHost) {
      // Assumi a sala: continuo de onde o host anterior parou (último estado válido que recebi), se houver.
      if (ultimoSnap) estado = estadoDeSnapshot(ultimoSnap, sorteio);
      n = (ultimoSnap?.n ?? 0) + 1;
      proximoEnvioMs = 0;
    }
    if (souHost()) sincronizarJogadores();
    if (!souHost()) { ultimoN = -1; ultimoHost = null; }
  }

  function aoReceber(evento: string, carga: unknown): void {
    if (evento === EVENTO_COMANDO) {
      if (!souHost()) return;
      const c = lerComando(carga);
      if (!c || c.id === id || !lista.some((p) => p.id === c.id) || !limite(c.id, agora())) return;
      if (c.dx !== undefined && c.dy !== undefined) definirDirecao(estado, c.id, c.dx, c.dy);
      if (c.bomba) soltarBomba(estado, c.id);
    } else if (evento === EVENTO_ESTADO) {
      const s = lerSnapshot(carga);
      if (!s || s.h === id) return;
      // Só vale o estado vindo de quem a presença elegeu host, e sempre para frente.
      if (host !== null && s.h !== host) return;
      if (s.h === ultimoHost && s.n <= ultimoN) return;
      ultimoHost = s.h; ultimoN = s.n; ultimoSnap = s;
      if (!souHost()) estado = estadoDeSnapshot(s, sorteio);
    }
  }

  transporte.aoMudarStatus((s) => { status = s; });
  transporte.aoMudarPresencas(aoMudarPresencas);
  transporte.aoReceber(aoReceber);
  transporte.entrar({ id, apelido: op.apelido, entrou: entrouEm });

  return {
    id,
    estado: () => estado,
    souHost,
    presencas: () => lista,
    status: () => status,
    comando(dx, dy, bomba = false) {
      if (souHost()) {
        definirDirecao(estado, id, dx, dy);
        if (bomba) soltarBomba(estado, id);
        return;
      }
      transporte.enviar(EVENTO_COMANDO, { id, dx, dy, ...(bomba ? { bomba: true } : {}) });
    },
    tick(dtMs) {
      if (!souHost()) return;
      passo(estado, Math.min(Math.max(0, dtMs), DT_MAX_MS));
      proximoEnvioMs -= dtMs;
      if (proximoEnvioMs <= 0 && lista.length > 1) {
        proximoEnvioMs = INTERVALO_ESTADO_MS;
        n += 1;
        transporte.enviar(EVENTO_ESTADO, criarSnapshot(estado, id, n));
      }
    },
    encerrar() { transporte.sair(); },
  };
}

export { apelidoPadrao };

// Relé em memória para testes: simula o canal (presença + broadcast sem eco para quem envia).
export function criarRele() {
  type Ponta = { eu: Presenca | null; pres?: (b: unknown) => void; msg?: (e: string, c: unknown) => void; st?: (s: StatusRede) => void; fora: boolean };
  const pontas: Ponta[] = [];
  const avisarPresencas = () => {
    const lista = pontas.filter((p) => p.eu && !p.fora).map((p) => p.eu);
    for (const p of pontas) if (!p.fora) p.pres?.(lista);
  };
  return {
    novoTransporte(): Transporte & { cair(): void } {
      const ponta: Ponta = { eu: null, fora: false };
      pontas.push(ponta);
      return {
        entrar(eu) { ponta.eu = eu; ponta.st?.("ok"); avisarPresencas(); },
        enviar(evento, carga) {
          const copia = JSON.parse(JSON.stringify(carga));
          for (const o of pontas) if (o !== ponta && !o.fora) o.msg?.(evento, copia);
        },
        sair() { ponta.fora = true; avisarPresencas(); },
        cair() { ponta.fora = true; avisarPresencas(); },
        aoMudarPresencas(cb) { ponta.pres = cb; },
        aoReceber(cb) { ponta.msg = cb; },
        aoMudarStatus(cb) { ponta.st = cb; },
      };
    },
  };
}
