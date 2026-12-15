import Link from "next/link";
import { EmptyState } from "@/components/ui";

// Mesmo texto para "não existe", "foi removido" e "você não pode ver": não revela qual dos casos é.
export default function NaoEncontrado() {
  return (
    <EmptyState
      titulo="Página não encontrada"
      texto="O endereço pode estar errado, ou o conteúdo não está mais disponível."
      acao={<Link href="/feed">Voltar ao início</Link>}
    />
  );
}
