import Link from "next/link";
import { Button } from "@/components/ui";
import { sair } from "@/features/acesso/acoes";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";

// Provisório até a fatia 3 (publicar e ver): confirma a sessão e leva ao que já existe.
export default async function Home() {
  const eu = await exigirMembro();
  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Olá, {eu.nome}</h1>
      <p className={s.texto}>Você entrou como @{eu.usuario}. O feed chega na próxima fatia.</p>
      <div className={s.acoes}>
        {eu.papel === "admin" ? <Link href="/admin/convites">Gerenciar convites</Link> : null}
        <form action={sair}><Button type="submit" variant="secondary">Sair</Button></form>
      </div>
    </main>
  );
}
