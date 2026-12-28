import { Bolinha } from "@/features/presenca/Bolinha";
import p from "@/features/presenca/presenca.module.css";
import s from "./ui.module.css";

type Props = { nome: string; size?: 32 | 34 | 40 | 42 | 46 | 48 | 54 | 56 | 60 | 72 | 80 | 88 | 96 | 108; src?: string; usuario?: string; versao?: number;
  /** Id do perfil: com ele aparece a bolinha de online/offline (só dentro da área de membros). */
  perfilId?: string };

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const a = partes[0]?.[0] ?? "?";
  const b = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (a + b).toUpperCase();
}

// Imagem decorativa quando o nome já aparece ao lado; aqui o nome vai no alt só se não houver texto vizinho.
export function Avatar({ nome, size = 40, src, usuario, versao, perfilId }: Props) {
  // Com @usuario, a foto vem de /avatar/<usuario> (que devolve um GIF transparente quando a pessoa não tem foto, então
  // as iniciais por baixo continuam aparecendo e não há erro de carregamento).
  const imagem = src ?? (usuario ? `/avatar/${encodeURIComponent(usuario)}${versao ? `?v=${versao}` : ""}` : undefined);
  const avatar = (
    // Iniciais vêm de CSS (data-iniciais), não de texto no DOM: o avatar é uma imagem decorativa e
    // não deve competir com o nome acessível do link/botão que o contém (WCAG 2.5.3).
    <span
      className={s.avatar}
      data-iniciais={src ? undefined : iniciais(nome)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {imagem ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagem} alt="" width={size} height={size} loading={usuario ? "lazy" : undefined} decoding="async" />
      ) : null}
    </span>
  );
  if (!perfilId) return avatar;
  return <span className={p.caixa}>{avatar}<Bolinha perfilId={perfilId} /></span>;
}
