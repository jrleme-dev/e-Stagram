import type { Metadata } from "next";
import { Button, ErrorState } from "@/components/ui";
import { ListaPessoas } from "@/features/pessoas/ListaPessoas";
import { buscarPessoas, normalizarBusca } from "@/features/pessoas/dados";
import { TAMANHO_BUSCA_MAX } from "@/features/pessoas/tipos";
import { exigirMembro } from "@/lib/sessao";
import s from "@/features/pessoas/pessoas.module.css";

export const metadata: Metadata = { title: "Pessoas" };

export default async function PessoasPage({ searchParams }: PageProps<"/pessoas">) {
  await exigirMembro();
  const { q: bruto } = await searchParams;
  const q = normalizarBusca(Array.isArray(bruto) ? bruto[0] : bruto);
  const pagina = await buscarPessoas(q).catch(() => null);
  return (
    <>
      <h1 className={s.titulo}>Pessoas</h1>
      <form role="search" method="get" action="/pessoas" className={s.busca}>
        <div className={s.campo}>
          <label htmlFor="q-pessoas" className="sr-only">Buscar por nome ou @usuário</label>
          <input id="q-pessoas" name="q" type="search" defaultValue={q} maxLength={TAMANHO_BUSCA_MAX} placeholder="Buscar por nome ou @usuário" autoComplete="off" className={s.entrada} />
        </div>
        <Button type="submit" variant="secondary">Buscar</Button>
      </form>
      {pagina ? (
        <ListaPessoas
          key={q}
          iniciais={pagina.pessoas}
          proximo={pagina.proximo}
          origem={{ tipo: "busca", q }}
          vazio={q ? { titulo: "Ninguém encontrado", texto: "Tente outro nome ou @usuário." } : { titulo: "Ainda não há outras pessoas", texto: "Quando mais gente entrar, aparece aqui." }}
        />
      ) : (
        <ErrorState titulo="Não foi possível carregar as pessoas" texto="Atualize a página em instantes." />
      )}
    </>
  );
}
