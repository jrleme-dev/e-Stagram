import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { CartaoAniversario } from "@/features/aniversarios/CartaoAniversario";
import type { CartaoAniversario as Cartao } from "@/features/aniversarios/tipos";

export const metadata: Metadata = { title: "Prévia do cartão de aniversário" };

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const um: Cartao = { dia: "2026-12-28", visto: false, pessoas: [{ id: ID(1), usuario: "maria.souza", nome: "Maria Souza", eu: false }] };
const eu: Cartao = { dia: "2026-12-28", visto: false, pessoas: [{ id: ID(2), usuario: "joao.lima", nome: "João Lima", eu: true }] };
const grupo: Cartao = {
  dia: "2026-12-28", visto: false,
  pessoas: [
    { id: ID(3), usuario: "ana", nome: "Ana Paula", eu: false }, { id: ID(4), usuario: "bruno", nome: "Bruno Reis", eu: false },
    { id: ID(5), usuario: "carla", nome: "Carla Dias", eu: false },
  ],
};
const parado: Cartao = { ...um, visto: true };

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção). Nada é lido nem gravado.
export default function AniversariosPrevia() {
  const itens: Array<[string, Cartao]> = [["Uma pessoa (anima ao aparecer)", um], ["O próprio aniversariante", eu], ["Três pessoas (cartão agrupado)", grupo], ["Já visto (parado)", parado]];
  return (
    <main style={{ display: "grid", gap: "var(--space-5)", maxWidth: 640, margin: "0 auto", padding: "var(--space-5) var(--space-4)" }}>
      <h1>Prévia: cartão de aniversário</h1>
      {itens.map(([titulo, c]) => (
        <section key={titulo} aria-label={titulo} style={{ display: "grid", gap: "var(--space-2)" }}>
          <h2 style={{ fontSize: "var(--text-heading-sm-size)" }}>{titulo}</h2>
          <Card><CartaoAniversario postId={ID(9)} cartao={c} real={false} /></Card>
        </section>
      ))}
    </main>
  );
}
