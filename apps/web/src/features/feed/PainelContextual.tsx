import { Avatar, Card } from "@/components/ui";
import { FollowButton } from "@/components/social/FollowButton";
import { PESSOAS } from "./fixtures";
import s from "./feed.module.css";

// Diretório em ordem estável, sem recomendação personalizada (spec §6, "Conheça pessoas").
export function PainelContextual() {
  return (
    <>
      <Card className={s.panelCard}>
        <h2 className={s.panelTitle}>Conheça pessoas</h2>
        {PESSOAS.slice(0, 3).map((p) => (
          <div key={p.id} className={s.person}>
            <Avatar nome={p.nome} size={40} />
            <div className={s.personWho}>
              <strong>{p.nome}</strong>
              <span>@{p.usuario}</span>
            </div>
            <FollowButton nome={p.nome} />
          </div>
        ))}
      </Card>
      <Card className={s.panelCard}>
        <h2 className={s.panelTitle}>Sobre o e-Stagram</h2>
        <p className={s.legal}>
          Rede social interna, independente e voluntária. Os perfis são visíveis aos membros do grupo. O e-mail de cada pessoa fica visível só ao administrador.
        </p>
        <p className={s.legal}>
          <span>Termo de uso e aviso de privacidade chegam na fatia 2.</span>
          <span>v0.1 · prévia de interface</span>
        </p>
      </Card>
    </>
  );
}
