import Link from "next/link";
import { Avatar, Card, IconChevronRight } from "@/components/ui";
import { buscarSeguidores } from "@/features/pessoas/dados";
import type { PessoaView } from "@/features/pessoas/tipos";
import type { PerfilView } from "./dados";
import s from "./perfil.module.css";

const PREVIA = 3;

// Prévia de quem segue e de quem é seguido, com as mesmas regras de visibilidade das listas completas (RLS e função do banco).
// Se a consulta falhar, o painel some em vez de derrubar a página.
export async function PainelConexoes({ perfil }: { perfil: PerfilView }) {
  const [seguidores, seguindo] = await Promise.all([
    buscarSeguidores(perfil.id, "seguidores").then((p) => p.pessoas.slice(0, PREVIA)).catch(() => null),
    buscarSeguidores(perfil.id, "seguindo").then((p) => p.pessoas.slice(0, PREVIA)).catch(() => null),
  ]);
  if (!seguidores && !seguindo) return null;
  return (
    <Card className={s.painel}>
      <div className={s.painelCabeca}>
        <h2 className={s.painelTitulo}>Conexões</h2>
        <Link href={`/u/${perfil.usuario}/seguidores`} className={s.ver}>Ver todas</Link>
      </div>
      <Grupo titulo="Seguidores" pessoas={seguidores} vazio="Ninguém segue ainda." href={`/u/${perfil.usuario}/seguidores`} />
      <Grupo titulo="Seguindo" pessoas={seguindo} vazio="Ainda não segue ninguém." href={`/u/${perfil.usuario}/seguindo`} />
    </Card>
  );
}

function Grupo({ titulo, pessoas, vazio, href }: { titulo: string; pessoas: PessoaView[] | null; vazio: string; href: string }) {
  if (!pessoas) return null;
  return (
    <div className={s.grupo}>
      <p className={s.grupoTitulo}>{titulo}</p>
      {pessoas.length === 0 ? <p className={s.grupoVazio}>{vazio}</p> : (
        <ul className={s.pessoas}>
          {pessoas.map((p) => (
            <li key={p.id}>
              <Link href={`/u/${p.usuario}`} className={s.pessoa}>
                <Avatar nome={p.nome} size={40} usuario={p.usuario} />
                <span className={s.pessoaTexto}><strong>{p.nome}</strong><span>@{p.usuario}</span></span>
                <IconChevronRight size={20} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={href} className={s.verLista}>Abrir lista</Link>
    </div>
  );
}
