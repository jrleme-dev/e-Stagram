// Transporte da sala versus sobre o Supabase Realtime (canal PÚBLICO de Broadcast + Presence).
// Só a chave publicável (já pública no cliente); sem login, sem tabelas, sem dado de membro: o canal carrega apenas
// apelido livre, id aleatório e o estado do jogo. Carregado sob demanda (import dinâmico) só quando alguém entra na sala.
import type { StatusRede, Transporte } from "./sala";
import type { Presenca } from "./protocolo";

export const CANAL_SALA = "estagram-jogo-manutencao-v1";

export async function criarTransporteRealtime(): Promise<Transporte> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) throw new Error("realtime_indisponivel");
  const { createClient } = await import("@supabase/supabase-js");
  const cliente = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });

  let canal: ReturnType<typeof cliente.channel> | null = null;
  let aoPresencas: (b: unknown) => void = () => {};
  let aoMsg: (e: string, c: unknown) => void = () => {};
  let aoStatus: (s: StatusRede) => void = () => {};

  return {
    entrar(eu: Presenca) {
      canal = cliente.channel(CANAL_SALA, { config: { broadcast: { self: false, ack: false }, presence: { key: eu.id } } });
      const lista = () => {
        const estado = canal!.presenceState() as Record<string, Array<Record<string, unknown>>>;
        aoPresencas(Object.values(estado).map((metas) => metas[0]));
      };
      canal
        .on("presence", { event: "sync" }, lista)
        .on("broadcast", { event: "c" }, (m) => aoMsg("c", m.payload))
        .on("broadcast", { event: "s" }, (m) => aoMsg("s", m.payload))
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            aoStatus("ok");
            await canal!.track({ id: eu.id, apelido: eu.apelido, entrou: eu.entrou });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            aoStatus("erro");
          }
        });
    },
    enviar(evento, carga) {
      void canal?.send({ type: "broadcast", event: evento, payload: carga });
    },
    sair() {
      const c = canal;
      canal = null;
      if (c) void cliente.removeChannel(c);
      void cliente.realtime.disconnect();
    },
    aoMudarPresencas(cb) { aoPresencas = cb; },
    aoReceber(cb) { aoMsg = cb; },
    aoMudarStatus(cb) { aoStatus = cb; },
  };
}
