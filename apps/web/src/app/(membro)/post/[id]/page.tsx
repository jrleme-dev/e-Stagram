import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostCard } from "@/components/social/PostCard";
import { buscarPagina } from "@/features/feed/dados";
import { BotaoRemoverAdmin } from "@/features/governanca/BotaoRemoverAdmin";
import { Comentarios } from "@/features/interacoes/Comentarios";
import { buscarComentarios } from "@/features/interacoes/dados";
import { exigirMembro } from "@/lib/sessao";
import s from "@/features/perfil/perfil.module.css";

export const metadata: Metadata = { title: "Post" };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PostPage({ params }: PageProps<"/post/[id]">) {
  const eu = await exigirMembro();
  const { id } = await params;
  if (!RE_UUID.test(id)) notFound();
  const pagina = await buscarPagina({ aba: "detalhe", postId: id.toLowerCase() }).catch(() => null);
  const post = pagina?.posts[0];
  if (!post) notFound();
  const comentarios = await buscarComentarios(post.id).catch(() => ({ comentarios: [], proximo: null }));
  return (
    <>
      <Link href="/feed" className={s.voltar}>← Voltar ao início</Link>
      <h1 className="sr-only">Post de {post.autor.nome}</h1>
      <PostCard post={post} detalhe />
      {eu.papel === "admin" && !post.meu ? <BotaoRemoverAdmin tipo="post" id={post.id} /> : null}
      <Comentarios key={post.id} postId={post.id} iniciais={comentarios.comentarios} proximo={comentarios.proximo} eu={{ nome: eu.nome, usuario: eu.usuario }} />
    </>
  );
}
