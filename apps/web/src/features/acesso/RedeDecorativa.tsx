import { IconComment, IconHeart, IconImage, IconUser } from "@/components/ui";
import s from "./acesso.module.css";

// Ilustração abstrata de conexões: decorativa (aria-hidden), sem imagem externa e sem movimento contínuo.
export function RedeDecorativa() {
  return (
    <div className={s.rede} aria-hidden="true">
      <span className={`${s.orbita} ${s.o4}`} /><span className={`${s.orbita} ${s.o3}`} /><span className={`${s.orbita} ${s.o2}`} /><span className={`${s.orbita} ${s.o1}`} />
      <div className={s.orbe}>
        <svg width="70" height="70" viewBox="0 0 64 64" fill="none">
          <path d="M15 10h34a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8H29l-13 8v-8h-1a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="21" cy="29" r="3" fill="currentColor" /><circle cx="32" cy="29" r="3" fill="currentColor" /><circle cx="43" cy="29" r="3" fill="currentColor" />
        </svg>
      </div>
      <div className={`${s.cartaoFlutuante} ${s.f1}`}><IconComment size={24} /><span className={s.pontos}><i /><i /><i /></span></div>
      <div className={`${s.cartaoFlutuante} ${s.f2}`}><IconHeart size={24} /></div>
      <div className={`${s.cartaoFlutuante} ${s.f3}`}><IconImage size={24} /></div>
      <div className={`${s.cartaoFlutuante} ${s.f4}`}><IconUser size={24} /><IconUser size={24} /><IconUser size={24} /></div>
    </div>
  );
}
