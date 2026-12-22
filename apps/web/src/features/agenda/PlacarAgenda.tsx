import Link from "next/link";
import { meuPlacar } from "./dados";
import { PlacarPessoal } from "./Historico";
import s from "./agenda.module.css";

// Só no próprio perfil: dois números (respondidas e acertos), sem porcentagem, posição nem histórico de respostas.
export async function PlacarAgenda() {
  const p = await meuPlacar().catch(() => null);
  if (!p) return null;
  return (
    <div className={s.perfilPlacar}>
      <PlacarPessoal respondidas={p.respondidas} acertos={p.acertos} titulo="Quiz da Agenda" />
      <Link href="/agenda" className={s.botao}>Abrir a Agenda</Link>
    </div>
  );
}
