import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui";
import { buscarPagina } from "@/features/feed/dados";
import { PainelSobre } from "@/features/feed/PainelSobre";
import { PlacarAgenda } from "@/features/agenda/PlacarAgenda";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { BotaoBloquear } from "@/features/mensagens/BotaoBloquear";
import { BotaoMensagem } from "@/features/mensagens/BotaoMensagem";
import { BotaoSeguir } from "@/features/perfil/BotaoSeguir";
import { CabecalhoPerfil } from "@/features/perfil/CabecalhoPerfil";
import { ConteudoPerfil } from "@/features/perfil/ConteudoPerfil";
import { buscarPerfil } from "@/features/perfil/dados";
import { EditarPerfil } from "@/features/perfil/EditarPerfil";
import { PainelConexoes } from "@/features/perfil/PainelConexoes";
import { exigirMembro } from "@/lib/sessao";
import s from "@/features/perfil/perfil.module.css";

export async function generateMetadata({ params }: PageProps<"/u/[usuario]">): Promise<Metadata> {
  const { usuario } = await params;
  return { title: `@${decodeURIComponent(usuario).slice(0, 40)}` };
}

export default async function PerfilPage({ params }: PageProps<"/u/[usuario]">) {
  const eu = await exigirMembro();
  const { usuario } = await params;
  const perfil = await buscarPerfil(usuario, eu.id);
  if (!perfil) notFound();

  const pagina = await buscarPagina({ aba: "perfil", autor: perfil.id }).catch(() => null);

  // Mesmo cabeçalho para o próprio perfil e o de outros membros; só as ações mudam. A decisão vem do servidor
  // (relação da sessão com o perfil), nunca de um estado do cliente; o banco confere de novo em cada ação.
  const acoes = perfil.ehEu ? (
    <EditarPerfil nome={perfil.nome} usuario={perfil.usuario} bio={perfil.bio} cargo={perfil.cargo ?? ""} setor={perfil.setor ?? ""} temFoto={perfil.temFoto} aniversario={perfil.aniversario} />
  ) : (
    <>
      <BotaoSeguir id={perfil.id} nome={perfil.nome} inicial={perfil.euSigo} />
      {perfil.euSigo && perfil.meSegue ? <BotaoMensagem id={perfil.id} nome={perfil.nome} /> : null}
      <BotaoBloquear id={perfil.id} nome={perfil.nome} />
      <BotaoDenunciar tipo="perfil" alvo={perfil.id} nome={perfil.nome} />
    </>
  );

  return (
    <>
      <CabecalhoPerfil perfil={perfil} acoes={acoes} />
      <div className={s.grade2}>
        {pagina ? (
          <ConteudoPerfil
            key={perfil.id}
            autorId={perfil.id}
            iniciais={pagina.posts}
            proximo={pagina.proximo}
            vazio={perfil.ehEu ? "Você ainda não publicou nada." : `${perfil.nome} ainda não publicou nada.`}
          />
        ) : (
          <ErrorState titulo="Não foi possível carregar os posts" texto="Atualize a página em instantes." />
        )}
        <aside className={s.rail} aria-label="Conexões e privacidade">
          <PainelConexoes perfil={perfil} />
          {perfil.ehEu ? <PlacarAgenda /> : null}
          <PainelSobre />
        </aside>
      </div>
    </>
  );
}
