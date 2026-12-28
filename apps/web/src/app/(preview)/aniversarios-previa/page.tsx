import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { CartaoAniversario } from "@/features/aniversarios/CartaoAniversario";
import { MesAniversarios } from "@/features/aniversarios/MesAniversarios";
import type { Aniversariante, CartaoAniversario as Cartao } from "@/features/aniversarios/tipos";

export const metadata: Metadata = { title: "Prévia dos aniversários" };

const ID = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const um: Cartao = { dia: "2026-12-28", visto: false, pessoas: [{ id: ID(1), usuario: "marina", nome: "Marina Lopes", eu: false }] };
const eu: Cartao = { dia: "2026-12-28", visto: false, pessoas: [{ id: ID(2), usuario: "joao.lima", nome: "João Lima", eu: true }] };
const grupo: Cartao = {
  dia: "2026-12-28", visto: false,
  pessoas: [
    { id: ID(3), usuario: "marina", nome: "Marina Lopes", eu: false }, { id: ID(4), usuario: "rafa.lima", nome: "Rafael Lima", eu: false },
    { id: ID(5), usuario: "camila", nome: "Camila Alves", eu: false },
  ],
};
const seis: Cartao = {
  dia: "2026-12-28", visto: true,
  pessoas: ["Ana Beatriz Nogueira de Albuquerque", "Bruno Costa", "Camila Alves", "Daniel Santos", "Eduarda Fernandes Lima", "Felipe Moraes"]
    .map((nome, i) => ({ id: ID(10 + i), usuario: `pessoa${i}`, nome, eu: false })),
};

const mes = (id: number, usuario: string, nome: string, dia: number, extra: Partial<Aniversariante> = {}): Aniversariante => ({
  perfilId: ID(id), usuario, nome, dia, eu: false, hoje: false, postId: null, ...extra,
});
const POST = ID(90);
const listaGrupo: Aniversariante[] = [
  mes(6, "bruno", "Bruno Costa", 4), mes(7, "yumi", "Yumi Sato", 12), mes(8, "lucas.v", "Lucas Vieira", 22),
  mes(3, "marina", "Marina Lopes", 28, { hoje: true, postId: POST }), mes(4, "rafa.lima", "Rafael Lima", 28, { hoje: true, postId: POST }),
  mes(5, "camila", "Camila Alves", 28, { hoje: true, postId: POST }), mes(9, "ana.f", "Ana Freitas", 31),
];
const listaUma: Aniversariante[] = [listaGrupo[0]!, listaGrupo[1]!, mes(3, "marina", "Marina Lopes", 28, { hoje: true, postId: POST }), listaGrupo[6]!];

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção). Nada é lido nem gravado.
export default function AniversariosPrevia() {
  const cartoes: Array<[string, Cartao]> = [["Uma pessoa (anima ao aparecer)", um], ["O próprio aniversariante", eu], ["Três pessoas (cartão agrupado)", grupo], ["Seis pessoas, nomes longos, já visto (parado)", seis]];
  const base = {
    ano: 2026, mes: 12, hoje: { ano: 2026, mes: 12, dia: 28 }, minhaData: null, hrefAnterior: "/aniversarios-previa", hrefProximo: "/aniversarios-previa", hrefMesAtual: null,
  };
  return (
    <main style={{ display: "grid", gap: "var(--space-6)", maxWidth: 1130, margin: "0 auto", padding: "var(--space-6) var(--space-4)" }}>
      <h1>Prévia: cartões de aniversário</h1>
      <div style={{ display: "grid", gap: "var(--space-5)", maxWidth: 690 }}>
        {cartoes.map(([titulo, c]) => (
          <section key={titulo} aria-label={titulo} style={{ display: "grid", gap: "var(--space-2)" }}>
            <h2 style={{ fontSize: "var(--text-heading-sm-size)" }}>{titulo}</h2>
            <Card><CartaoAniversario postId={ID(99)} cartao={c} real={false} /></Card>
          </section>
        ))}
      </div>
      <h1>Prévia: página do mês (três hoje)</h1>
      <MesAniversarios {...base} lista={listaGrupo} />
      <h1>Prévia: página do mês (uma pessoa hoje)</h1>
      <MesAniversarios {...base} lista={listaUma} />
    </main>
  );
}
