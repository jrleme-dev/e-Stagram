import Link from "next/link";
import type { Metadata } from "next";
import { ListaFiltravel } from "@/features/eventos/ListaFiltravel";
import type { ResumoEvento } from "@/features/eventos/tipos";
import s from "@/features/eventos/eventos.module.css";

export const metadata: Metadata = { title: "Prévia de Eventos" };

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção). Datas relativas a agora.
export const dynamic = "force-dynamic";

function em(dias: number, hora: number, duracaoH = 2): { inicio: string; fim: string } {
  const base = new Date();
  base.setUTCHours(hora + 3, 0, 0, 0); // hora de Brasília
  const ini = new Date(base.getTime() + dias * 86400000);
  return { inicio: ini.toISOString(), fim: new Date(ini.getTime() + duracaoH * 3600000).toISOString() };
}

function evento(i: number, titulo: string, local: string, dias: number, hora: number, extra: Partial<ResumoEvento> = {}): ResumoEvento {
  const { inicio, fim } = em(dias, hora);
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`, titulo, inicio, fim, terminaEm: fim, diaInteiro: false, local, estado: "ativo", trecho: "",
    capaPath: null, postId: null, meuLembrete: { vespera: false, noDia: false },
    instanteVespera: inicio, instanteNoDia: inicio, ...extra,
  };
}

export default function EventosPrevia() {
  const agora = new Date();
  const itens = [
    evento(1, "Confraternização de fim de ano", "Salão de festas, sede", 0, Math.max(agora.getUTCHours() - 3 - 1, 0)),
    evento(2, "Treinamento de segurança da informação", "Sala de treinamento 2", 2, 15),
    evento(3, "Reunião de alinhamento do trimestre", "Online (Meet)", 2, 10),
    evento(4, "Café com a diretoria", "Copa do 3º andar", 9, 9, { estado: "cancelado" }),
    evento(5, "Workshop de atendimento ao cliente com um título bem longo para testar a quebra de linha", "Auditório principal, bloco B", 20, 14),
  ];
  return (
    <div style={{ maxWidth: 1040, margin: "0 auto", padding: "var(--space-4)" }}>
      <div className={s.pagina}>
        <header className={s.cab}><div><h1 className={s.cabTitulo}>Eventos</h1><p className={s.cabTexto}>Prévia com dados fictícios.</p></div></header>
        <ListaFiltravel
          itens={itens} capas={{}} agoraIso={agora.toISOString()} aba="proximos"
          abas={
            <nav className={s.segmento} aria-label="Período">
              <Link href="/eventos-previa" aria-current="page">Próximos</Link>
              <Link href="/eventos-previa">Passados</Link>
            </nav>
          }
          rail={<section className={s.painel}><h2>Meus lembretes</h2><p>Você ainda não marcou nenhum lembrete.</p></section>}
        />
      </div>
    </div>
  );
}
