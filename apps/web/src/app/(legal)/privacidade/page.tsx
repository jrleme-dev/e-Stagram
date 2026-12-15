import type { Metadata } from "next";
import { VERSAO_DOCUMENTOS } from "@/lib/validacao";

export const metadata: Metadata = { title: "Aviso de privacidade" };

// Texto-base para revisão do operador (LGPD). Mudou o texto: altere a versão em lib/validacao.ts e em public.documento_legal.
export default function Privacidade() {
  return (
    <>
      <h1>Aviso de privacidade</h1>
      <p>Versão {VERSAO_DOCUMENTOS}.</p>
      <h2>Quais dados tratamos</h2>
      <ul>
        <li>Cadastro: e-mail, nome, @usuario, senha (guardada apenas em forma de hash) e, se você quiser, foto, bio, cargo e setor.</li>
        <li>Uso: publicações, imagens, comentários, curtidas, seguidores e notificações.</li>
        <li>Segurança: registros de ações administrativas e aceite deste aviso e do termo de uso (versão e data).</li>
      </ul>
      <h2>Para que usamos</h2>
      <p>Apenas para operar o e-Stagram: autenticar você, exibir seu perfil e conteúdo aos demais membros e manter a segurança. Não vendemos nem compartilhamos dados para publicidade.</p>
      <h2>Quem vê o quê</h2>
      <p>Seu e-mail é visível somente ao operador. Nome, @usuario, foto, bio, cargo, setor e publicações são visíveis aos membros ativos.</p>
      <h2>Seus direitos</h2>
      <p>Você pode corrigir seus dados, pedir exclusão da conta e do conteúdo, e obter informações sobre o tratamento, falando com o operador.</p>
      <h2>Retenção</h2>
      <p>Mantemos os dados enquanto a conta existir. Ao excluir a conta, o conteúdo e as imagens são removidos ou anonimizados.</p>
    </>
  );
}
