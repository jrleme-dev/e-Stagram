import Link from "next/link";
import { Avatar, Card, IconComment } from "@/components/ui";
import { CartaoAniversario } from "@/features/aniversarios/CartaoAniversario";
import { CartaoAvisoAgenda } from "@/features/agenda/CartaoAvisoAgenda";
import { CartaoEventoFeed } from "@/features/eventos/CartaoEventoFeed";
import { EnqueteCard } from "@/features/enquetes/EnqueteCard";
import { TextoComMencoes } from "@/features/mencoes/TextoComMencoes";
import { MenuDenunciaPost } from "@/features/posts/MenuDenunciaPost";
import { GrafismoTema, IconeSelo, MotivoTema } from "@/features/temas/ArteTema";
import { aceitaTema, temaPorId } from "@/features/temas/catalogo";
import { TemaAnimado } from "@/features/temas/TemaAnimado";
import tm from "@/features/temas/temas.module.css";
import { MenuPost } from "@/features/posts/MenuPost";
import type { PostView } from "@/features/feed/tipos";
import { CurtidaProvider } from "./CurtidaContexto";
import { LikeButton } from "./LikeButton";
import { MediaGrid } from "./MediaGrid";
import { cx } from "@/components/ui/cx";
import s from "./social.module.css";

export function PostCard({ post, detalhe = false }: { post: PostView; detalhe?: boolean }) {
  const { autor } = post;
  // Posts reais têm id de autor; os da prévia (dados fictícios) não viram link.
  const real = autor.id !== undefined;
  const comInteracoes = post.curtidas !== undefined && post.comentarios !== undefined;
  // Evento ativo e aviso da Agenda no feed ganham destaque animado (borda em degradê girando + brilho); cancelado e detalhe ficam sem.
  // Os dois são posts do sistema: sem avatar, nome nem menu do autor.
  const doSistema = Boolean(post.evento || post.agenda || post.aniversario);
  const destaque = !detalhe && (post.evento?.estado === "ativo" || post.agenda !== undefined);
  // Tema do post (ticket 68): em post de membro, com ou sem enquete; id desconhecido vira post normal, com texto e mídia intactos.
  const tema = !doSistema && aceitaTema(post) ? temaPorId(post.tema) : undefined;
  const temMenu = !doSistema && (Boolean(post.meu) || real);
  // O anúncio de evento é do evento, não de quem o cadastrou: sem avatar, nome nem menu do autor.
  const cabecalho = doSistema ? null : (
        <header className={s.postHead}>
          <Avatar nome={autor.nome} size={46} usuario={real ? autor.usuario : undefined} perfilId={real ? autor.id : undefined} />
          <div className={s.postWho}>
            {/* Nome, @usuario e tempo na mesma linha (como na prancha); o menu de três pontos fica à direita. */}
            <p className={s.postName}>
              {real ? (
                <Link href={`/u/${autor.usuario}`} className={s.autorLink}>
                  <strong>{autor.nome}</strong> <span className={s.postUsuario}>@{autor.usuario}</span>
                </Link>
              ) : (
                <><strong>{autor.nome}</strong> <span className={s.postUsuario}>@{autor.usuario}</span></>
              )}
              <span className={s.postUsuario} aria-hidden="true"> · </span>
              {real ? (
                <Link href={`/post/${post.id}`} className={s.tempoLink}><time title={post.quandoAbsoluto}>{post.quando}</time></Link>
              ) : (
                <time className={s.postUsuario} title={post.quandoAbsoluto}>{post.quando}</time>
              )}
              {post.editado ? <span className={s.postUsuario}> · editado</span> : null}
            </p>
            {autor.cargo ? <p className={s.caption}>{autor.cargo}</p> : null}
          </div>
          {post.meu ? (
            <MenuPost id={post.id} texto={post.texto} podeEditar={post.podeEditar ?? false} aposExcluir={detalhe ? "feed" : "atualizar"} tema={temaPorId(post.tema)?.id ?? null} aceitaTema={aceitaTema(post)} />
          ) : real ? (
            <MenuDenunciaPost id={post.id} />
          ) : null}
        </header>
  );
  const selo = tema ? <span className={tm.selo}><IconeSelo id={tema.id} />{tema.nome}</span> : null;
  const conteudo = (
    <Card
      className={cx(destaque && s.postEvento, tema && tm.cartao)}
      {...(doSistema ? { "data-destaque": "" } : tema ? {} : { "data-filete": "" })}
      {...(tema ? { "data-menu": temMenu ? "" : undefined, "data-so-texto": post.midias.length === 0 ? "" : undefined } : {})}
    >
      {tema ? <GrafismoTema id={tema.id} /> : null}
      <article aria-label={post.evento ? `Evento: ${post.evento.titulo}` : post.agenda ? "Aviso da Agenda" : post.aniversario ? "Cartão de aniversário" : `Publicação de @${autor.usuario}${tema ? `, tema ${tema.nome}` : ""}`} className={s.post}>
        {tema ? (
          <div className={tm.topo}>
            <div className={tm.esq}>{cabecalho}{selo}</div>
            <MotivoTema id={tema.id} />
          </div>
        ) : cabecalho}
        {/* Texto do usuário é sempre renderizado como texto (React escapa); nunca como HTML. */}
        {post.evento ? (
          <CartaoEventoFeed evento={post.evento} capa={post.midias[0]} plano />
        ) : post.agenda ? (
          <CartaoAvisoAgenda aviso={post.agenda} />
        ) : post.aniversario ? (
          <CartaoAniversario postId={post.id} cartao={post.aniversario} real={real} />
        ) : (
          <>
            {post.texto ? <p className={cx(s.postBody, tema && tm.corpo)}><TextoComMencoes texto={post.texto} mencionados={post.mencionados} /></p> : null}
            {post.midias.length > 0 ? <MediaGrid midias={post.midias} /> : null}
          </>
        )}
        {post.enquete ? <EnqueteCard postId={real ? post.id : undefined} inicial={post.enquete} ehAutor={post.meu ?? false} /> : null}
        {comInteracoes ? (
          <footer className={s.actions}>
            <LikeButton inicial={post.curtido ?? false} total={post.curtidas ?? 0} postId={real ? post.id : undefined} />
            {real ? (
              <Link href={`/post/${post.id}#comentarios`} className={s.action} aria-label={`${post.comentarios} comentários, abrir conversa`}>
                <IconComment size={20} /> <span aria-hidden="true">{post.comentarios}</span>
              </Link>
            ) : (
              <span className={s.action} aria-label={`${post.comentarios} comentários`}>
                <IconComment size={20} /> {post.comentarios}
              </span>
            )}
          </footer>
        ) : null}
      </article>
    </Card>
  );
  // O provider une o botão e o duplo toque na imagem (curtir sem descurtir).
  const completo = comInteracoes ? (
    <CurtidaProvider alvoId={real ? post.id : undefined} curtido={post.curtido ?? false} total={post.curtidas ?? 0} reacoes={post.reacoes}>{conteudo}</CurtidaProvider>
  ) : conteudo;
  // A casca do tema define a cor (data-tema-post) e começa a animação quando o cartão aparece na tela.
  return tema ? <TemaAnimado id={tema.id}>{completo}</TemaAnimado> : completo;
}
