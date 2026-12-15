import s from "./ui.module.css";

type Props = { nome: string; size?: 32 | 40 | 48 | 80 | 96; src?: string };

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const a = partes[0]?.[0] ?? "?";
  const b = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (a + b).toUpperCase();
}

// Imagem decorativa quando o nome já aparece ao lado; aqui o nome vai no alt só se não houver texto vizinho.
export function Avatar({ nome, size = 40, src }: Props) {
  return (
    // Iniciais vêm de CSS (data-iniciais), não de texto no DOM: o avatar é uma imagem decorativa e
    // não deve competir com o nome acessível do link/botão que o contém (WCAG 2.5.3).
    <span
      className={s.avatar}
      data-iniciais={src ? undefined : iniciais(nome)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} />
      ) : null}
    </span>
  );
}
