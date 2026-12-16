"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar, Button, Dialog, EmptyState, ErrorState, IconButton, IconTrash, Spinner } from "@/components/ui";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { useOnline } from "@/lib/conectividade";
import { carregarMaisComentarios, enviarComentario, excluirComentario } from "./acoes";
import { LIMITE_COMENTARIO, type ComentarioView } from "./tipos";
import s from "./interacoes.module.css";

// Conta por pontos de código Unicode (um emoji conta 1), igual ao banco.
const contar = (t: string) => Array.from(t).length;

const MENSAGENS = {
  vazio: "Escreva algo antes de enviar.",
  invalido: "Esse comentário não pode ser enviado. Confira o tamanho e os caracteres.",
  limite: "Muitos comentários seguidos. Aguarde um minuto e tente de novo.",
  indisponivel: "Não foi possível enviar agora. Seu texto continua aqui; tente de novo.",
} as const;

type Props = { postId: string; iniciais: ComentarioView[]; proximo: string | null; eu: { nome: string; usuario: string } };

export function Comentarios({ postId, iniciais, proximo, eu }: Props) {
  const online = useOnline();
  const [lista, setLista] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [falhouMais, setFalhouMais] = useState(false);
  const [excluir, setExcluir] = useState<ComentarioView | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroExcluir, setErroExcluir] = useState(false);
  // O mesmo id vale até o envio dar certo: reenviar após falha de rede não duplica o comentário.
  const idPendente = useRef<string | null>(null);
  const ocupado = useRef(false);

  const n = contar(texto);
  const passou = n > LIMITE_COMENTARIO;
  const vazio = texto.trim().length === 0;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || vazio || passou) return;
    setEnviando(true);
    setErro(null);
    idPendente.current ??= crypto.randomUUID();
    const id = idPendente.current;
    const r = await enviarComentario(id, postId, texto).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) {
      const limpo = texto.replace(/\r\n?/g, "\n").trim();
      setLista((l) => [...l, { id, texto: limpo, autor: eu, quando: "agora", quandoAbsoluto: "", meu: true }]);
      setTexto("");
      idPendente.current = null;
    } else {
      setErro(MENSAGENS[r.motivo]);
      // Erro de validação: o texto muda, então o próximo envio é outro comentário.
      if (r.motivo !== "indisponivel") idPendente.current = null;
    }
    setEnviando(false);
  }

  async function mais() {
    if (!cursor || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhouMais(false);
    const r = await carregarMaisComentarios(postId, cursor).catch(() => ({ erro: true as const }));
    if ("erro" in r) setFalhouMais(true);
    else {
      setLista((atual) => {
        const ja = new Set(atual.map((c) => c.id));
        return [...atual, ...r.comentarios.filter((c) => !ja.has(c.id))];
      });
      setCursor(r.proximo);
    }
    setCarregando(false);
    ocupado.current = false;
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    setErroExcluir(false);
    const r = await excluirComentario(excluir.id).catch(() => ({ ok: false }));
    if (r.ok) {
      const id = excluir.id;
      setLista((l) => l.filter((c) => c.id !== id));
      setExcluir(null);
    } else setErroExcluir(true);
    setExcluindo(false);
  }

  return (
    <section id="comentarios" aria-labelledby="titulo-comentarios" className={s.secao}>
      <h2 id="titulo-comentarios" className={s.titulo}>Comentários</h2>

      <form onSubmit={(e) => void enviar(e)} className={s.form} noValidate>
        <label htmlFor="novo-comentario" className="sr-only">Escreva um comentário</label>
        <textarea
          id="novo-comentario"
          className={s.texto}
          rows={2}
          placeholder="Escreva um comentário"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-describedby="contador-comentario"
          aria-invalid={passou || undefined}
        />
        <div className={s.barra}>
          <span id="contador-comentario" className={s.contador} data-alerta={n >= LIMITE_COMENTARIO - 40 || undefined}>
            {n}/{LIMITE_COMENTARIO}{passou ? " · acima do limite" : ""}
          </span>
          <Button type="submit" loading={enviando} disabled={vazio || passou || !online}>{online ? "Comentar" : "Sem conexão"}</Button>
        </div>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro}</p>
      </form>

      {lista.length === 0 ? (
        <EmptyState titulo="Nenhum comentário ainda" texto="Comece a conversa." />
      ) : (
        <ul className={s.lista}>
          {lista.map((c) => (
            <li key={c.id} className={s.item}>
              <Avatar nome={c.autor.nome} size={32} usuario={c.autor.usuario} />
              <div className={s.corpo}>
                <p className={s.quem}>
                  <Link href={`/u/${c.autor.usuario}`} className={s.autor}><strong>{c.autor.nome}</strong> <span className={s.muted}>@{c.autor.usuario}</span></Link>
                  <span className={s.muted}> · <time title={c.quandoAbsoluto || undefined}>{c.quando}</time></span>
                </p>
                {/* Texto do usuário sempre como texto (React escapa); nunca como HTML. */}
                <p className={s.texto2}>{c.texto}</p>
              </div>
              {c.meu ? (
                <IconButton label="Excluir meu comentário" variant="danger" icon={<IconTrash />} onClick={() => { setErroExcluir(false); setExcluir(c); }} />
              ) : (
                <BotaoDenunciar tipo="comentario" alvo={c.id} />
              )}
            </li>
          ))}
        </ul>
      )}

      {falhouMais ? <ErrorState titulo="Não foi possível carregar mais" acao={<Button variant="secondary" onClick={() => void mais()}>Tentar de novo</Button>} /> : null}
      {cursor && !falhouMais ? (
        <div className={s.mais}>
          <Button variant="secondary" onClick={() => void mais()} disabled={carregando}>
            {carregando ? <Spinner /> : null} {carregando ? "Carregando…" : "Ver mais comentários"}
          </Button>
        </div>
      ) : null}

      <Dialog
        aberto={excluir !== null}
        onFechar={() => setExcluir(null)}
        titulo="Excluir este comentário?"
        acoes={
          <>
            <Button variant="secondary" onClick={() => setExcluir(null)} disabled={excluindo}>Cancelar</Button>
            <IconButton label="Excluir" variant="danger" icon={excluindo ? <Spinner /> : <IconTrash />} onClick={() => void confirmarExclusao()} disabled={excluindo} aria-busy={excluindo || undefined} />
          </>
        }
      >
        <p>O comentário deixará de aparecer para todas as pessoas. Essa ação não pode ser desfeita.</p>
        {erroExcluir ? <p className={s.erro} role="alert">Não foi possível excluir agora. Tente de novo.</p> : null}
      </Dialog>
    </section>
  );
}
