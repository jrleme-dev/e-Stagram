import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui";
import { buscarPerfil } from "@/features/perfil/dados";
import { ListaPessoas } from "./ListaPessoas";
import { buscarSeguidores } from "./dados";
import type { TipoLista } from "./tipos";
import { exigirMembro } from "@/lib/sessao";
import s from "./pessoas.module.css";

// Páginas /u/[usuario]/seguidores e /seguindo. Quem pode ver é decidido pela RLS (perfis ativos, só dentro do grupo).
export async function PaginaLista({ usuario, tipo }: { usuario: string; tipo: TipoLista }) {
  const eu = await exigirMembro();
  const perfil = await buscarPerfil(usuario, eu.id);
  if (!perfil) notFound();
  const pagina = await buscarSeguidores(perfil.id, tipo).catch(() => null);
  const titulo = tipo === "seguidores" ? `Seguidores de ${perfil.nome}` : `${perfil.nome} segue`;
  return (
    <>
      <Link href={`/u/${perfil.usuario}`} className={s.voltar}>← Voltar ao perfil</Link>
      <h1 className={s.titulo}>{titulo}</h1>
      {pagina ? (
        <ListaPessoas
          key={`${perfil.id}-${tipo}`}
          iniciais={pagina.pessoas}
          proximo={pagina.proximo}
          origem={{ tipo, perfilId: perfil.id }}
          vazio={tipo === "seguidores" ? { titulo: "Ninguém segue ainda" } : { titulo: "Ainda não segue ninguém" }}
        />
      ) : (
        <ErrorState titulo="Não foi possível carregar a lista" texto="Atualize a página em instantes." />
      )}
    </>
  );
}
