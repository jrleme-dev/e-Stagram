import { Avatar, Card, IconComment } from "@/components/ui";
import type { PostFicticio } from "@/features/feed/fixtures";
import { LikeButton } from "./LikeButton";
import { MediaGrid } from "./MediaGrid";
import s from "./social.module.css";

export function PostCard({ post }: { post: PostFicticio }) {
  const { autor } = post;
  return (
    <Card>
      <article aria-label={`Publicação de ${autor.nome}`} className={s.post}>
        <header className={s.postHead}>
          <Avatar nome={autor.nome} size={40} />
          <div className={s.postWho}>
            <p className={s.postName}>
              <strong>{autor.nome}</strong> <span className={s.muted}>@{autor.usuario}</span>
            </p>
            <p className={s.caption}>
              {autor.cargo ? <>{autor.cargo} · </> : null}
              <time dateTime="2026-12-15" title={post.quandoAbsoluto}>{post.quando}</time>
              {post.editado ? <> · editado</> : null}
            </p>
          </div>
        </header>
        {/* Texto do usuário é sempre renderizado como texto (React escapa); nunca como HTML. */}
        <p className={s.postBody}>{post.texto}</p>
        {post.midias.length > 0 ? <MediaGrid midias={post.midias} /> : null}
        <footer className={s.actions}>
          <LikeButton inicial={post.curtido ?? false} total={post.curtidas} />
          <span className={s.action} aria-label={`${post.comentarios} comentários`}>
            <IconComment size={20} /> {post.comentarios}
          </span>
        </footer>
      </article>
    </Card>
  );
}
