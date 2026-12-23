import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { DATAS_FESTIVAS } from "@e-stagram/design-tokens/festivos.generated";
import { buscarExcecoesFestivas } from "@/features/festivos/acoes";
import { GerirTemas } from "@/features/festivos/GerirTemas";
import s from "@/features/acesso/acesso.module.css";
import { chaveDesligada, festivoDoDia, hojeBrasilia, janela } from "@/lib/festivos";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Temas" };

export default async function AdminTemas() {
  await exigirMembro({ admin: true, proxima: "/admin/temas" });
  const hoje = hojeBrasilia();
  const ano = +hoje.slice(0, 4);
  // Lê pelo banco como administrador (a mesma função dos membros); se falhar, avisa em vez de mostrar tudo "ligado".
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("festivo_excecoes");
  const ex = await buscarExcecoesFestivas();
  // Mostra a janela que ainda não passou: a do ano corrente, ou a do seguinte se já terminou.
  const padrao = DATAS_FESTIVAS.map((d) => {
    let a = ano;
    if (janela(d, a)[1] < hoje) a = ano + 1;
    const [inicio, fim] = janela(d, a);
    return { id: d.id, nome: d.nome, emoji: d.emoji, inicio, fim, ano: a, desligada: ex.desligadas.includes(chaveDesligada(d.id, a)) };
  }).sort((x, y) => x.inicio.localeCompare(y.inicio));
  const paletas = DATAS_FESTIVAS.map((d) => ({ id: d.id, nome: d.nome }));
  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Temas festivos</h1>
      <p className={s.texto}>
        Natal, Ano Novo, Páscoa e outras datas mudam as cores e mostram uma saudação no início. Aqui você desliga uma data neste ano ou cria datas extras
        (só com as paletas aprovadas). A mudança chega à web em até 5 minutos e ao app ao abri-lo. Toda ação vai para a auditoria.
      </p>
      {error ? <Banner tom="warning">Não foi possível ler as exceções agora (a função pode não estar publicada ainda). Mostrando só o calendário padrão.</Banner> : null}
      <GerirTemas hoje={hoje} noAr={festivoDoDia(hoje, ex)?.nome ?? null} padrao={padrao} extras={ex.extras.filter((e) => e.fim >= hoje)} paletas={paletas} />
    </main>
  );
}
