import type { Metadata } from "next";
import { VERSAO_DOCUMENTOS } from "@/lib/validacao";

export const metadata: Metadata = { title: "Termo de uso" };

// Texto-base para revisão do operador. Mudou o texto: altere a versão em lib/validacao.ts e em public.documento_legal.
export default function Termos() {
  return (
    <>
      <h1>Termo de uso</h1>
      <p>Versão {VERSAO_DOCUMENTOS}.</p>
      <h2>O que é o e-Stagram</h2>
      <p>Rede social fechada, de acesso só por convite, mantida de forma independente e voluntária por um operador. Não tem vínculo com nenhuma empresa.</p>
      <h2>Regras de convivência</h2>
      <ul>
        <li>Seja respeitoso. Não publique assédio, discriminação, ameaças, conteúdo ilegal ou que exponha dados de terceiros.</li>
        <li>Publique só conteúdo seu ou que você tenha direito de compartilhar. Você continua dono do que publica e autoriza o e-Stagram a exibi-lo para os demais membros.</li>
        <li>Não tente burlar convites, limites ou controles de acesso, nem acessar dados de outras pessoas.</li>
        <li>Você pode denunciar conteúdos. O operador pode remover conteúdo e suspender contas que violem estas regras.</li>
      </ul>
      <h2>Instants</h2>
      <ul>
        <li>Instants são fotos tiradas na hora, enviadas só aos seus seguidores mútuos, vistas uma vez e que expiram em 24 horas. As regras de convivência valem também para eles.</li>
        <li>Você pode denunciar um Instant enquanto o vê. Nesse caso, a foto fica guardada por até 30 dias para análise do operador, conforme o aviso de privacidade.</li>
      </ul>
      <h2>Mensagens diretas</h2>
      <ul>
        <li>Só é possível enviar mensagem a quem você e a outra pessoa se seguem mutuamente. As regras de convivência valem também nas conversas.</li>
        <li>Você pode bloquear qualquer membro e denunciar uma mensagem. Ao denunciar, as últimas 20 mensagens da conversa são enviadas ao operador, que pode suspender contas que violem as regras.</li>
        <li>As mensagens ficam guardadas em texto legível, sem criptografia de ponta a ponta, conforme o aviso de privacidade. Não envie senhas nem dados sensíveis.</li>
      </ul>
      <h2>Conta e convite</h2>
      <p>O convite é pessoal, ligado ao seu e-mail e de uso único. Você é responsável por manter sua senha em segredo.</p>
      <h2>Sem garantias</h2>
      <p>O serviço é oferecido como está, sem garantia de disponibilidade. Pode ser alterado ou encerrado pelo operador.</p>
    </>
  );
}
