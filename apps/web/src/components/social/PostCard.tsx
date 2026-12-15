import { Avatar, Card, IconComment } from "@/components/ui";
import type { PostView } from "@/features/feed/tipos";
import { LikeButton } from "./LikeButton";
import { MediaGrid } from "./MediaGrid";
import s from "./social.module.css";

export function PostCard({ post }: { post: PostView }) {
  const { autor } = post;
  const comInteracoes = post.curtidas !== undefined && post.comentarios !== undefined;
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
              <time title={post.quandoAbsoluto}>{post.quando}</time>
              {post.editado ? <> · editado</> : null}
            </p>
          </div>
        </header>
        {/* Texto do usuário é sempre renderizado como texto (React escapa); nunca como HTML. */}
        {post.texto ? <p className={s.postBody}>{post.texto}</p> : null}
        {post.midias.length > 0 ? <MediaGrid midias={post.midias} /> : null}
        {comInteracoes ? (
          <footer className={s.actions}>
            <LikeButton inicial={post.curtido ?? false} total={post.curtidas ?? 0} />
            <span className={s.action} aria-label={`${post.comentarios} comentários`}>
              <IconComment size={20} /> {post.comentarios}
            </span>
          </footer>
        ) : null}
      </article>
    </Card>
  );
}
