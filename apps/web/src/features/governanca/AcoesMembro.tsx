"use client";

import { useActionState, useState } from "react";
import { Button, Dialog, Input, Textarea } from "@/components/ui";
import { apagarMembro, liberarTrocaSenha, moderarMembro } from "./acoes";
import { ACOES_MEMBRO, MOTIVO_ADMIN_MAX, type AcaoMembro, type EstadoAdmin, type MembroAdmin } from "./tipos";
import s from "./governanca.module.css";

type Escolha = AcaoMembro | "apagar" | "senha";

function disponiveis(m: MembroAdmin): Escolha[] {
  if (m.papel === "admin") return [];
  if (m.status === "ativo") return ["senha", "suspender", "desativar"];
  if (m.status === "suspenso") return ["reativar", "desativar"];
  // desativado
  return [...(m.anonimizado ? [] : (["reativar", "anonimizar"] as const)), "apagar"];
}

function FormModerar({ membro, acao, fechar }: { membro: MembroAdmin; acao: AcaoMembro; fechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoAdmin, FormData>(moderarMembro, {});
  const info = ACOES_MEMBRO[acao];
  const grave = acao === "anonimizar" || acao === "desativar";
  if (estado.ok) {
    return (
      <>
        <p className={s.sucesso} role="status">{estado.ok}</p>
        <div className={s.acoes}><Button onClick={fechar}>Fechar</Button></div>
      </>
    );
  }
  return (
    <form action={enviar}>
      <input type="hidden" name="perfil" value={membro.id} />
      <input type="hidden" name="acao" value={acao} />
      <p>{info.texto}</p>
      <Textarea label="Motivo (vai para a auditoria)" name="motivo" rows={2} maxLength={MOTIVO_ADMIN_MAX} required />
      {grave ? (
        <label className={s.opcao}>
          <input type="checkbox" name="confirmar" />
          <span>Entendi e quero {info.rotulo.toLowerCase()} @{membro.usuario}.</span>
        </label>
      ) : null}
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <div className={s.acoes} style={{ marginTop: "var(--space-3)" }}>
        <Button variant="secondary" onClick={fechar} disabled={pendente}>Cancelar</Button>
        <Button type="submit" variant={info.variante} loading={pendente}>{info.rotulo}</Button>
      </div>
    </form>
  );
}

function FormLiberarSenha({ membro, fechar }: { membro: MembroAdmin; fechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoAdmin, FormData>(liberarTrocaSenha, {});
  if (estado.codigo) {
    return (
      <>
        <p className={s.sucesso} role="status">{estado.ok}</p>
        <p>Código para @{membro.usuario}:</p>
        <p style={{ fontSize: "var(--text-title-size, 2rem)", fontWeight: 700, letterSpacing: "0.3em", textAlign: "center" }} aria-label={`Código ${estado.codigo.split("").join(" ")}`}>{estado.codigo}</p>
        <p className={s.meta}>O membro abre &quot;Esqueceu sua senha?&quot; na tela de entrada, informa o @usuário, este código e a senha nova. Depois de fechar esta janela o código não aparece mais; gere outro se precisar.</p>
        <div className={s.acoes}><Button onClick={fechar}>Fechar</Button></div>
      </>
    );
  }
  return (
    <form action={enviar}>
      <input type="hidden" name="perfil" value={membro.id} />
      <p>Gera um código de 6 dígitos, de uso único e válido por 30 minutos, para @{membro.usuario} criar uma senha nova. Confirme antes, por outro meio, que é mesmo a pessoa quem pediu. Um código anterior ainda não usado deixa de valer.</p>
      <Textarea label="Motivo (vai para a auditoria)" name="motivo" rows={2} maxLength={MOTIVO_ADMIN_MAX} required />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <div className={s.acoes} style={{ marginTop: "var(--space-3)" }}>
        <Button variant="secondary" onClick={fechar} disabled={pendente}>Cancelar</Button>
        <Button type="submit" loading={pendente}>Gerar código</Button>
      </div>
    </form>
  );
}

function FormApagar({ membro, fechar }: { membro: MembroAdmin; fechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoAdmin, FormData>(apagarMembro, {});
  if (estado.ok) {
    return (
      <>
        <p className={s.sucesso} role="status">{estado.ok}</p>
        <div className={s.acoes}><Button onClick={fechar}>Fechar</Button></div>
      </>
    );
  }
  return (
    <form action={enviar}>
      <input type="hidden" name="perfil" value={membro.id} />
      <p>Apaga a conta e tudo o que ela publicou (posts, comentários, curtidas, seguidores e arquivos). Não dá para desfazer. Só resta o registro de auditoria, sem dados pessoais.</p>
      <Textarea label="Motivo (vai para a auditoria)" name="motivo" rows={2} maxLength={MOTIVO_ADMIN_MAX} required />
      <Input label="Digite APAGAR para confirmar" name="confirmacao" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <div className={s.acoes} style={{ marginTop: "var(--space-3)" }}>
        <Button variant="secondary" onClick={fechar} disabled={pendente}>Cancelar</Button>
        <Button type="submit" variant="danger" loading={pendente}>Apagar conta</Button>
      </div>
    </form>
  );
}

// Botões por situação da conta. O banco revalida tudo (papel, 2FA, estado); o botão que não cabe só some da tela.
export function AcoesMembro({ membro }: { membro: MembroAdmin }) {
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const lista = disponiveis(membro);
  if (lista.length === 0) return <span className={s.meta}>—</span>;
  const rotulo = (e: Escolha) => (e === "apagar" ? "Apagar" : e === "senha" ? "Liberar troca de senha" : ACOES_MEMBRO[e].rotulo);
  const fechar = () => setEscolha(null);

  return (
    <>
      <div className={s.acoes}>
        {lista.map((e) => (
          <Button key={e} variant={e === "apagar" || e === "anonimizar" || e === "desativar" ? "danger" : "secondary"} onClick={() => setEscolha(e)} aria-label={`${rotulo(e)} @${membro.usuario}`}>
            {rotulo(e)}
          </Button>
        ))}
      </div>
      <Dialog aberto={escolha !== null} onFechar={fechar} titulo={escolha ? `${rotulo(escolha)} @${membro.usuario}` : ""}>
        {escolha === "apagar" ? <FormApagar membro={membro} fechar={fechar} /> : escolha === "senha" ? <FormLiberarSenha membro={membro} fechar={fechar} /> : escolha ? <FormModerar membro={membro} acao={escolha} fechar={fechar} /> : null}
      </Dialog>
    </>
  );
}
