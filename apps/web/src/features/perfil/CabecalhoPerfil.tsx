import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, IconBolo, IconShield } from "@/components/ui";
import { rotuloData } from "@/features/aniversarios/tipos";
import type { PerfilView } from "./dados";
import s from "./perfil.module.css";

// Cabeçalho reutilizável (UI-UX Perfil v1.0): serve ao próprio perfil e ao de outros membros; só as ações mudam
// (o chamador decide pelas permissões que o servidor já calculou). Capa decorativa feita de tokens, não é imagem enviada.
export function CabecalhoPerfil({ perfil, acoes }: { perfil: PerfilView; acoes: ReactNode }) {
  const cargo = [perfil.cargo, perfil.setor].filter(Boolean).join(" · ");
  return (
    <section className={s.card} aria-labelledby="perfil-nome">
      <div className={s.capa} aria-hidden="true"><span className={s.anel} /><span className={`${s.anel} ${s.anel2}`} /><span className={`${s.anel} ${s.anel3}`} /></div>
      <div className={s.principal}>
        <div className={s.linhaIdentidade}>
          <div className={s.identidade}>
            <span className={s.avatarSobre}><Avatar nome={perfil.nome} size={108} usuario={perfil.usuario} perfilId={perfil.id} /></span>
            <div className={s.identidadeTexto}>
              <h1 id="perfil-nome" className={s.nome}>{perfil.nome}</h1>
              <p className={s.usuario}>@{perfil.usuario}</p>
              {perfil.bio ? <p className={s.bio}>{perfil.bio}</p> : null}
              {cargo ? <p className={s.papel}><IconShield size={20} /> <span>{cargo}</span></p> : null}
              {perfil.aniversario ? <p className={s.papel}><IconBolo size={20} /> <span>Aniversário: {rotuloData(perfil.aniversario)}</span></p> : null}
            </div>
          </div>
          {acoes ? <div className={s.acoes}>{acoes}</div> : null}
        </div>
        <ul className={s.stats} aria-label="Números do perfil">
          <li><Link href="#publicacoes" className={s.stat}><strong>{perfil.publicacoes}</strong> <span>{perfil.publicacoes === 1 ? "Publicação" : "Publicações"}</span></Link></li>
          <li><Link href={`/u/${perfil.usuario}/seguidores`} className={s.stat}><strong>{perfil.seguidores}</strong> <span>{perfil.seguidores === 1 ? "Seguidor" : "Seguidores"}</span></Link></li>
          <li><Link href={`/u/${perfil.usuario}/seguindo`} className={s.stat}><strong>{perfil.seguindo}</strong> <span>Seguindo</span></Link></li>
        </ul>
      </div>
    </section>
  );
}
