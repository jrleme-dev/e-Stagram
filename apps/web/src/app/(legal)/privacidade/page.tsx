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
        <li>Uso: publicações, imagens, comentários, curtidas, seguidores, notificações e mensagens diretas.</li>
        <li>Segurança: registros de ações administrativas e aceite deste aviso e do termo de uso (versão e data).</li>
      </ul>
      <h2>Para que usamos</h2>
      <p>Apenas para operar o e-Stagram: autenticar você, exibir seu perfil e conteúdo aos demais membros e manter a segurança. Não vendemos nem compartilhamos dados para publicidade.</p>
      <h2>Quem vê o quê</h2>
      <p>Seu e-mail é visível somente ao operador. Nome, @usuario, foto, bio, cargo, setor e publicações são visíveis aos membros ativos.</p>
      <h2>Instants</h2>
      <ul>
        <li>O Instant é uma foto tirada na hora e enviada aos seus seguidores mútuos. Cada pessoa vê uma vez e ele expira em 24 horas; depois a foto é apagada do armazenamento.</li>
        <li>O operador não vê os Instants no uso normal. A exceção é a denúncia: o Instant denunciado fica guardado por até 30 dias para análise, e cada visualização pelo operador é registrada.</li>
        <li>Não há como impedir que alguém fotografe a tela ao ver um Instant. Envie só o que você aceitaria que fosse guardado.</li>
      </ul>
      <h2>Agenda Diária</h2>
      <ul>
        <li>O e-Stagram mostra a Agenda Diária da empresa. As edições e os arquivos ligados a elas são apagados automaticamente após 30 dias.</li>
        <li>Se você responder ao quiz diário, guardamos sua resposta por até 30 dias e mantemos apenas dois números no seu perfil (quantas perguntas você respondeu e quantas acertou), até a exclusão da conta. Não há ranking nem lista pública de respostas.</li>
        <li>A Agenda Diária pode trazer fotos do dia (por exemplo, registros de eventos da empresa), escolhidas e legendadas por um editor. Elas ficam guardadas no banco, só aparecem a membros ativos e são apagadas junto com a edição, após 30 dias.</li>
        <li>O arquivo original que o editor envia fica restrito a editores e administradores e não é guardado.</li>
      </ul>
      <h2>Eventos da empresa</h2>
      <ul>
        <li>Os eventos são visíveis a todos os membros ativos. Cada evento gera uma publicação no feed Geral. Eventos encerrados são apagados automaticamente 30 dias depois do término; os cancelados, 7 dias depois do cancelamento.</li>
        <li>Se você tocar em &quot;Lembrar-me&quot;, guardamos qual lembrete você escolheu (na véspera, no dia ou os dois) e avisamos no sino e, se você ligou, no celular. Ninguém vê quem marcou lembrete: só o total aparece no evento. Os lembretes são apagados com o evento ou com a exclusão da conta.</li>
        <li>Quem organiza um evento aparece como criador dele, e a ação de criar, cancelar ou remover fica registrada para a administração.</li>
      </ul>
      <h2>Mensagens diretas</h2>
      <ul>
        <li>As mensagens trocadas entre dois membros ficam guardadas no banco de dados do e-Stagram em texto legível: não há criptografia de ponta a ponta. Por isso, não use as mensagens para senhas, dados bancários ou segredos.</li>
        <li>O operador não lê as conversas no uso normal. A exceção é a denúncia: ao denunciar uma mensagem, as últimas 20 mensagens daquela conversa são copiadas para análise, guardadas por até 30 dias e lidas apenas pelo operador, com registro dessa leitura.</li>
        <li>O operador, como administrador do banco de dados, tem acesso técnico ao armazenamento. Ele não usa esse acesso para ler conversas, mas você deve saber que ele existe.</li>
        <li>Quem recebe uma mensagem pode copiá-la, fotografá-la ou mostrá-la a outras pessoas. Apagar uma mensagem para todos remove o texto do e-Stagram, mas não desfaz o que alguém já copiou.</li>
        <li>Você pode bloquear qualquer membro. O bloqueio vale nos dois sentidos e a outra pessoa não é avisada.</li>
        <li>Por padrão, quem enviou vê quando você leu a mensagem (&quot;visto&quot;). Você pode desligar isso em Preferências; ao desligar, você também deixa de ver a leitura dos outros.</li>
        <li>As mensagens ficam guardadas até serem apagadas. Ao excluir sua conta, suas mensagens permanecem para a outra pessoa, sem identificar você (&quot;conta removida&quot;).</li>
      </ul>
      <h2>Avisos no aparelho (push)</h2>
      <p>Se você ligar os avisos no aparelho, o serviço de entrega do seu navegador ou celular (no Android, Google/Firebase) recebe apenas o aviso &quot;fulano enviou uma mensagem&quot;, sem o texto da conversa.</p>
      <h2>Seus direitos</h2>
      <p>Você pode corrigir seus dados, pedir exclusão da conta e do conteúdo, e obter informações sobre o tratamento, falando com o operador.</p>
      <h2>Retenção</h2>
      <p>Mantemos os dados enquanto a conta existir. Ao excluir a conta, o conteúdo e as imagens são removidos ou anonimizados.</p>
    </>
  );
}
