import Link from "next/link";
import { EmptyState } from "@/components/ui";

// 404 global (fora da área de membros): mesma mensagem neutra, sem revelar nada.
// Quem não tem sessão vê "/feed" redirecionar para a entrada.
export const metadata = { title: "Página não encontrada", robots: { index: false } };

export default function NaoEncontrado() {
  return (
    <main id="conteudo" style={{ maxWidth: 560, margin: "0 auto", padding: "var(--space-6) var(--space-4)" }}>
      <EmptyState
        titulo="Página não encontrada"
        texto="O endereço pode estar errado, ou o conteúdo não está mais disponível."
        acao={<Link href="/feed">Voltar ao início</Link>}
      />
    </main>
  );
}
