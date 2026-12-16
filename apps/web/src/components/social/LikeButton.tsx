"use client";

import { IconHeart, IconHeartFill } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import { CurtidaProvider, useCurtida } from "./CurtidaContexto";
import s from "./social.module.css";

type Props = { inicial: boolean; total: number; postId?: string };

// Dentro de um CurtidaProvider (PostCard), compartilha o estado com o duplo toque na imagem.
// Sozinho (usos antigos), cria o próprio provider.
export function LikeButton(props: Props) {
  const ctx = useCurtida();
  if (ctx) return <Botao temPost={props.postId !== undefined} />;
  return (
    <CurtidaProvider postId={props.postId} inicial={props.inicial} total={props.total}>
      <Botao temPost={props.postId !== undefined} />
    </CurtidaProvider>
  );
}

function Botao({ temPost }: { temPost: boolean }) {
  const c = useCurtida()!;
  const online = useOnline();
  return (
    <>
      <button
        type="button"
        className={s.action}
        aria-pressed={c.curtido}
        aria-label={c.curtido ? `Descurtir, ${c.total} curtidas` : `Curtir, ${c.total} curtidas`}
        onClick={() => void c.alternar()}
        disabled={!online && temPost}
        data-like={c.curtido || undefined}
        data-pendente={c.pendente || undefined}
        aria-busy={c.pendente || undefined}
      >
        {c.curtido ? <IconHeartFill size={20} /> : <IconHeart size={20} />}
        <span aria-hidden="true">{c.total}</span>
      </button>
      <span role="status" className={c.aviso ? s.avisoAcao : "sr-only"}>{c.aviso}</span>
    </>
  );
}
