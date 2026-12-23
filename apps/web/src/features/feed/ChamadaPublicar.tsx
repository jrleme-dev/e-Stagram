import Link from "next/link";
import { Avatar, IconImage, IconPoll } from "@/components/ui";
import { EnfeiteBotao } from "@/features/festivos/EnfeiteBotao";
import s from "./feed.module.css";

// Compositor compacto do feed (v2.0 FEED-01). Não escreve nada aqui: leva à tela de publicar, onde o banco valida tudo.
export function ChamadaPublicar({ nome, usuario }: { nome: string; usuario?: string }) {
  return (
    <section className={s.chamada} aria-label="Nova publicação">
      <Avatar nome={nome} size={42} usuario={usuario} />
      <div className={s.chamadaCorpo}>
        <Link href="/publicar" className={s.chamadaCampo}>O que você quer compartilhar?</Link>
        <div className={s.chamadaAcoes}>
          <Link href="/publicar" className={s.chamadaLink}><IconImage size={20} /> Imagem</Link>
          <Link href="/publicar" className={s.chamadaLink}><IconPoll size={20} /> Enquete</Link>
          <Link href="/publicar" data-ui="botao-primario" className={`${s.chamadaLink} ${s.chamadaPublicar}`}>Publicar<EnfeiteBotao /></Link>
        </div>
      </div>
    </section>
  );
}
