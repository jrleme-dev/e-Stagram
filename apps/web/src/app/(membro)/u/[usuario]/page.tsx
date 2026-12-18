import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui";
import { buscarPagina } from "@/features/feed/dados";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { BotaoBloquear } from "@/features/mensagens/BotaoBloquear";
import { BotaoMensagem } from "@/features/mensagens/BotaoMensagem";
import { BotaoSeguir } from "@/features/perfil/BotaoSeguir";
import { buscarPerfil } from "@/features/perfil/dados";
import { ListaPosts } from "@/features/perfil/ListaPosts";
import { ErrorState } from "@/components/ui";
import { exigirMembro } from "@/lib/sessao";
import s from "@/features/perfil/perfil.module.css";

export async function generateMetadata({ params }: PageProps<"/u/[usuario]">): Promise<Metadata> {
  const { usuario } = await params;
  return { title: `@${decodeURIComponent(usuario).slice(0, 40)}` };
}

export default async function PerfilPage({ params }: PageProps<"/u/[usuario]">) {
  const eu = await exigirMembro();
  const { usuario } = await params;
  const perfil = await buscarPerfil(usuario, eu.id);
  if (!perfil) notFound();

  const pagina = await buscarPagina({ aba: "perfil", autor: perfil.id }).catch(() => null);
  const cargo = [perfil.cargo, perfil.setor].filter(Boolean).join(" · ");

  return (
    <>
      <section className={s.cabeca} aria-labelledby="perfil-nome">
        {/* Capa decorativa de 112 px derivada dos tokens (v2.0 PERF-01); não é imagem enviada. */}
        <div className={s.capa} aria-hidden="true" />
        <div className={s.topo}>
          <span className={s.avatarSobre}><Avatar nome={perfil.nome} size={88} usuario={perfil.usuario} perfilId={perfil.id} /></span>
          <div className={s.quem}>
            <h1 id="perfil-nome" className={s.nome}>{perfil.nome}</h1>
            <p className={s.usuario}>@{perfil.usuario}</p>
            {cargo ? <p className={s.cargo}>{cargo}</p> : null}
          </div>
        </div>
        {!perfil.ehEu ? (
          <div className={s.acoes}>
            <BotaoSeguir id={perfil.id} nome={perfil.nome} inicial={perfil.euSigo} />
            {perfil.euSigo && perfil.meSegue ? <BotaoMensagem id={perfil.id} nome={perfil.nome} /> : null}
            <BotaoBloquear id={perfil.id} nome={perfil.nome} />
            <BotaoDenunciar tipo="perfil" alvo={perfil.id} nome={perfil.nome} />
          </div>
        ) : null}
        {perfil.bio ? <p className={s.bio}>{perfil.bio}</p> : null}
        <p className={s.contagens}>
          <Link href={`/u/${perfil.usuario}/seguidores`} className={s.contagem}><strong>{perfil.seguidores}</strong> {perfil.seguidores === 1 ? "seguidor" : "seguidores"}</Link>
          <Link href={`/u/${perfil.usuario}/seguindo`} className={s.contagem}><strong>{perfil.seguindo}</strong> seguindo</Link>
        </p>
      </section>

      <h2 className="sr-only">Posts de {perfil.nome}</h2>
      {pagina ? (
        <ListaPosts
          key={perfil.id}
          autorId={perfil.id}
          iniciais={pagina.posts}
          proximo={pagina.proximo}
          vazio={perfil.ehEu ? "Você ainda não publicou nada." : `${perfil.nome} ainda não publicou nada.`}
        />
      ) : (
        <ErrorState titulo="Não foi possível carregar os posts" texto="Atualize a página em instantes." />
      )}
    </>
  );
}
