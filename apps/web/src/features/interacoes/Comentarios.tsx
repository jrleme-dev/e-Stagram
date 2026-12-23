"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { TextoComMencoes } from "@/features/mencoes/TextoComMencoes";
import { useMencoes } from "@/features/mencoes/useMencoes";
import m from "@/features/mencoes/mencoes.module.css";
import { SeletorEmoji } from "@/features/emoji/SeletorEmoji";
import { Avatar, Button, Dialog, EmptyState, ErrorState, IconButton, IconTrash, Spinner } from "@/components/ui";
import { BarraReacoes } from "@/components/social/LikeButton";
import { CurtidaProvider } from "@/components/social/CurtidaContexto";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { useOnline } from "@/lib/conectividade";
import { carregarMaisComentarios, carregarRespostas, editarComentario, enviarComentario, excluirComentario } from "./acoes";
import { FigurinhaImg } from "@/features/figurinhas/FigurinhaImg";
import { SeletorFigurinhas } from "@/features/figurinhas/SeletorFigurinhas";
import type { FigurinhaView } from "@/features/figurinhas/tipos";
import fs from "@/features/figurinhas/figurinhas.module.css";
import { mesclar } from "./mesclar";
import { JANELA_EDICAO_MS, LIMITE_COMENTARIO, type ComentarioView } from "./tipos";
import s from "./interacoes.module.css";

// Conta por pontos de código Unicode (um emoji conta 1), igual ao banco.
const contar = (t: string) => Array.from(t).length;

const MENSAGENS = {
  vazio: "Escreva algo antes de enviar.",
  invalido: "Esse comentário não pode ser enviado. Confira o tamanho e os caracteres.",
  limite: "Muitos comentários seguidos. Aguarde um minuto e tente de novo.",
  figurinha: "Essa figurinha não está mais disponível. Escolha outra.",
  limiteFigurinha: "Limite de figurinhas por hora atingido. Tente mais tarde.",
  mencoesExcesso: "Marque no máximo 5 pessoas por comentário.",
  limiteMencoes: "Você atingiu o limite de marcações (30 por dia; @todos, 3 por dia). Tente de novo mais tarde.",
  sumiu: "O comentário que você ia responder não está mais disponível.",
  indisponivel: "Não foi possível enviar agora. Seu texto continua aqui; tente de novo.",
} as const;

const MENSAGENS_EDICAO = {
  vazio: "O comentário não pode ficar vazio.",
  invalido: "Esse texto não pode ser salvo. Confira o tamanho e os caracteres.",
  limite: "Muitas edições seguidas. Aguarde um minuto e tente de novo.",
  expirou: "O prazo de 30 minutos para editar já passou.",
  sumiu: "Esse comentário não está mais disponível para edição.",
  mencoesExcesso: "Marque no máximo 5 pessoas por comentário.",
  limiteMencoes: "Você atingiu o limite de marcações (30 por dia; @todos, 3 por dia). Tente de novo mais tarde.",
  indisponivel: "Não foi possível salvar agora. Seu texto continua aqui; tente de novo.",
} as const;

type Respostas = { itens: ComentarioView[]; cursor: string | null; aberto: boolean; carregando: boolean; falhou: boolean };
const SEM_RESPOSTAS: Respostas = { itens: [], cursor: null, aberto: false, carregando: false, falhou: false };

type Props = { postId: string; iniciais: ComentarioView[]; proximo: string | null; eu: { nome: string; usuario: string } };

export function Comentarios({ postId, iniciais, proximo, eu }: Props) {
  const online = useOnline();
  const router = useRouter();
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
  const [editando, setEditando] = useState<string | null>(null);
  // Respostas por comentário de origem (um nível). `respondendo` guarda o alvo e a raiz onde a resposta vai entrar.
  const [respostas, setRespostas] = useState<Record<string, Respostas>>({});
  const [respondendo, setRespondendo] = useState<{ alvo: ComentarioView; raiz: string } | null>(null);
  const [figurinha, setFigurinha] = useState<FigurinhaView | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const mencoes = useMencoes(campo, texto, setTexto);
  // O mesmo id vale até o envio dar certo: reenviar após falha de rede não duplica o comentário.
  const idPendente = useRef<string | null>(null);
  const ocupado = useRef(false);

  const n = contar(texto);
  const passou = n > LIMITE_COMENTARIO;
  const vazio = texto.trim().length === 0 && !figurinha;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || vazio || passou) return;
    setEnviando(true);
    setErro(null);
    idPendente.current ??= crypto.randomUUID();
    const id = idPendente.current;
    const alvo = respondendo;
    const r = await enviarComentario(id, postId, texto, alvo?.alvo.id, figurinha?.id).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) {
      const limpo = texto.replace(/\r\n?/g, "\n").trim();
      const novo: ComentarioView = { id, texto: limpo, autor: eu, quando: "agora", quandoAbsoluto: "", criadoEm: new Date().toISOString(), meu: true, respostas: 0, mencionados: r.mencionados, figurinha: figurinha ?? undefined };
      if (alvo) {
        const raiz = alvo.raiz;
        const antes = respostas[raiz] ?? SEM_RESPOSTAS;
        const totalAntes = lista.find((c) => c.id === raiz)?.respostas ?? 0;
        setLista((l) => l.map((c) => (c.id === raiz ? { ...c, respostas: c.respostas + 1 } : c)));
        setRespostas((m) => {
          const atual = m[raiz] ?? SEM_RESPOSTAS;
          return { ...m, [raiz]: { ...atual, aberto: true, itens: mesclar(atual.itens, [novo]) } };
        });
        setRespondendo(null);
        // Respostas que ainda não tinham sido abertas: busca as existentes, senão só a nova apareceria.
        if (antes.itens.length === 0 && totalAntes > 0) void conferirRespostas(raiz);
      } else {
        setLista((l) => mesclar(l, [novo]));
        // Há páginas por carregar: traz o resto para a nova entrar no lugar certo (a mais recente fica no fim).
        if (cursor) void completarLista(novo);
      }
      setTexto("");
      setFigurinha(null);
      idPendente.current = null;
      // Atualiza o que vem do servidor na página (contador de comentários do post).
      router.refresh();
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

  // Confere com o servidor as respostas de uma raiz (primeira página), preservando o que já está na tela.
  async function conferirRespostas(raiz: string) {
    const r = await carregarRespostas(raiz).catch(() => ({ erro: true as const }));
    if ("erro" in r) return;
    setRespostas((m) => {
      const atual = m[raiz] ?? SEM_RESPOSTAS;
      return { ...m, [raiz]: { ...atual, itens: mesclar(r.comentarios, atual.itens), cursor: r.proximo } };
    });
  }

  // Com mais páginas ainda por carregar, o comentário novo (o mais recente) só fica na posição certa depois do resto.
  async function completarLista(novo: ComentarioView) {
    let atual = cursor;
    let juntos: ComentarioView[] = [];
    for (let i = 0; i < 10 && atual; i++) {
      const r = await carregarMaisComentarios(postId, atual).catch(() => ({ erro: true as const }));
      if ("erro" in r) return;
      juntos = [...juntos, ...r.comentarios];
      atual = r.proximo;
    }
    setLista((l) => {
      const ids = new Set(juntos.map((c) => c.id));
      const base = l.filter((c) => c.id !== novo.id && !ids.has(c.id));
      return [...base, ...juntos, novo].filter((c, i, v) => v.findIndex((x) => x.id === c.id) === i);
    });
    setCursor(atual);
  }

  async function salvarEdicao(c: ComentarioView, novoTexto: string): Promise<string | null> {
    const r = await editarComentario(c.id, novoTexto).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (!r.ok) return MENSAGENS_EDICAO[r.motivo];
    const aplicar = (x: ComentarioView): ComentarioView => (x.id === c.id ? { ...x, texto: r.texto, editado: true, mencionados: r.mencionados } : x);
    setLista((l) => l.map(aplicar));
    setRespostas((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, itens: v.itens.map(aplicar) }])));
    setEditando(null);
    return null;
  }

  // Abre ou fecha as respostas; na primeira abertura busca a primeira página.
  async function alternarRespostas(raiz: string) {
    const atual = respostas[raiz] ?? SEM_RESPOSTAS;
    if (atual.aberto) {
      setRespostas((m) => ({ ...m, [raiz]: { ...atual, aberto: false } }));
      return;
    }
    if (atual.itens.length > 0) {
      setRespostas((m) => ({ ...m, [raiz]: { ...atual, aberto: true } }));
      return;
    }
    await maisRespostas(raiz, true);
  }

  async function maisRespostas(raiz: string, primeira = false) {
    const base = respostas[raiz] ?? SEM_RESPOSTAS;
    if (base.carregando || (!primeira && !base.cursor)) return;
    setRespostas((m) => ({ ...m, [raiz]: { ...base, aberto: true, carregando: true, falhou: false } }));
    const r = await carregarRespostas(raiz, primeira ? undefined : base.cursor ?? undefined).catch(() => ({ erro: true as const }));
    setRespostas((m) => {
      const atual = m[raiz] ?? base;
      if ("erro" in r) return { ...m, [raiz]: { ...atual, carregando: false, falhou: true } };
      const ja = new Set(atual.itens.map((c) => c.id));
      return { ...m, [raiz]: { ...atual, carregando: false, cursor: r.proximo, itens: [...atual.itens, ...r.comentarios.filter((c) => !ja.has(c.id))] } };
    });
  }

  function responder(alvo: ComentarioView, raiz: string) {
    setRespondendo({ alvo, raiz });
    setErro(null);
    campo.current?.focus();
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    setErroExcluir(false);
    const r = await excluirComentario(excluir.id).catch(() => ({ ok: false }));
    if (r.ok) {
      const id = excluir.id;
      const raiz = Object.keys(respostas).find((k) => respostas[k].itens.some((c) => c.id === id));
      if (raiz) {
        setRespostas((m) => ({ ...m, [raiz]: { ...m[raiz], itens: m[raiz].itens.filter((c) => c.id !== id) } }));
        setLista((l) => l.map((c) => (c.id === raiz ? { ...c, respostas: Math.max(0, c.respostas - 1) } : c)));
      } else {
        // Apagar um comentário leva as respostas junto (o banco faz o mesmo).
        setLista((l) => l.filter((c) => c.id !== id));
        setRespostas((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
      }
      if (respondendo && (respondendo.alvo.id === id || respondendo.raiz === id)) setRespondendo(null);
      setExcluir(null);
      router.refresh();
    } else setErroExcluir(true);
    setExcluindo(false);
  }

  return (
    <section id="comentarios" aria-labelledby="titulo-comentarios" className={s.secao}>
      <h2 id="titulo-comentarios" className={s.titulo}>Comentários</h2>

      <form onSubmit={(e) => void enviar(e)} className={s.form} noValidate>
        <label htmlFor="novo-comentario" className="sr-only">{respondendo ? "Escreva uma resposta" : "Escreva um comentário"}</label>
        {respondendo ? (
          <p className={s.respondendo}>
            <span>Respondendo a <strong>@{respondendo.alvo.autor.usuario}</strong></span>
            <Button variant="ghost" onClick={() => setRespondendo(null)} disabled={enviando}>Cancelar</Button>
          </p>
        ) : null}
        <div className={m.caixa}>
          <textarea
            ref={campo}
            id="novo-comentario"
            className={s.texto}
            rows={2}
            placeholder={respondendo ? "Escreva uma resposta. Use @ para marcar alguém." : "Escreva um comentário. Use @ para marcar alguém."}
            value={texto}
            onChange={(e) => mencoes.aoDigitar(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => { mencoes.aoTeclar(e); }}
            onBlur={() => setTimeout(mencoes.fechar, 150)}
            role="combobox"
            aria-expanded={mencoes.sugestoes.length > 0}
            aria-controls="comentario-sugestoes"
            aria-autocomplete="list"
            aria-activedescendant={mencoes.sugestoes.length > 0 ? `sugestao-comentario-${mencoes.ativa}` : undefined}
            aria-describedby="contador-comentario"
            aria-invalid={passou || undefined}
          />
          {mencoes.sugestoes.length > 0 ? (
            <ul id="comentario-sugestoes" role="listbox" aria-label="Pessoas para marcar" className={m.lista}>
              {mencoes.sugestoes.map((sg, i) => (
                <li
                  key={sg.usuario}
                  id={`sugestao-comentario-${i}`}
                  role="option"
                  aria-selected={i === mencoes.ativa}
                  className={m.opcao}
                  onMouseDown={(e) => { e.preventDefault(); mencoes.escolher(sg); }}
                >
                  <strong>@{sg.usuario}</strong>
                  <span className={m.nomeOpcao}>{sg.nome}{sg.sigo ? " · você segue" : ""}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {figurinha ? (
          <p className={fs.previa}>
            {figurinha.url ? <FigurinhaImg url={figurinha.url} alt="Figurinha escolhida" somUrl={figurinha.somUrl} /> : null}
            <Button variant="ghost" onClick={() => setFigurinha(null)} disabled={enviando}>Remover figurinha</Button>
          </p>
        ) : null}
        <div className={s.barra}>
          <SeletorEmoji campo={campo} valor={texto} aoMudar={setTexto} desabilitado={enviando} />
          <Button variant="secondary" onClick={() => setEscolhendo(true)} disabled={enviando || !online}>Figurinha</Button>
          <span id="contador-comentario" className={s.contador} data-alerta={n >= LIMITE_COMENTARIO - 40 || undefined}>
            {n}/{LIMITE_COMENTARIO}{passou ? " · acima do limite" : ""}
          </span>
          <Button type="submit" loading={enviando} disabled={vazio || passou || !online}>{online ? (respondendo ? "Responder" : "Comentar") : "Sem conexão"}</Button>
        </div>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro}</p>
      </form>

      {escolhendo ? <SeletorFigurinhas onFechar={() => setEscolhendo(false)} onEscolher={(f) => { setFigurinha(f); setEscolhendo(false); idPendente.current = null; }} /> : null}

      {lista.length === 0 ? (
        <EmptyState titulo="Nenhum comentário ainda" texto="Comece a conversa." />
      ) : (
        <ul className={s.lista}>
          {lista.map((c) => {
            const r = respostas[c.id] ?? SEM_RESPOSTAS;
            return (
              <li key={c.id} className={s.itemGrupo}>
                <ItemComentario c={c} aoResponder={() => responder(c, c.id)} aoExcluir={() => { setErroExcluir(false); setExcluir(c); }} editando={editando === c.id} aoEditar={() => setEditando(c.id)} aoCancelarEdicao={() => setEditando(null)} aoSalvar={(t) => salvarEdicao(c, t)} />
                {c.respostas > 0 ? (
                  <Button variant="ghost" className={s.verRespostas} aria-expanded={r.aberto} onClick={() => void alternarRespostas(c.id)} loading={r.carregando && !r.aberto}>
                    {r.aberto ? "Ocultar respostas" : c.respostas === 1 ? "Ver 1 resposta" : `Ver ${c.respostas} respostas`}
                  </Button>
                ) : null}
                {r.aberto ? (
                  <div className={s.respostas}>
                    <ul className={s.lista} aria-label={`Respostas a ${c.autor.nome}`}>
                      {r.itens.map((x) => (
                        <li key={x.id}>
                          <ItemComentario c={x} aoResponder={() => responder(x, c.id)} aoExcluir={() => { setErroExcluir(false); setExcluir(x); }} editando={editando === x.id} aoEditar={() => setEditando(x.id)} aoCancelarEdicao={() => setEditando(null)} aoSalvar={(t) => salvarEdicao(x, t)} />
                        </li>
                      ))}
                    </ul>
                    {r.falhou ? <ErrorState titulo="Não foi possível carregar as respostas" acao={<Button variant="secondary" onClick={() => void maisRespostas(c.id, r.itens.length === 0)}>Tentar de novo</Button>} /> : null}
                    {r.cursor && !r.falhou ? (
                      <Button variant="secondary" onClick={() => void maisRespostas(c.id)} loading={r.carregando}>Ver mais respostas</Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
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

type PropsItem = {
  c: ComentarioView; aoResponder: () => void; aoExcluir: () => void;
  editando: boolean; aoEditar: () => void; aoCancelarEdicao: () => void; aoSalvar: (texto: string) => Promise<string | null>;
};

function ItemComentario({ c, aoResponder, aoExcluir, editando, aoEditar, aoCancelarEdicao, aoSalvar }: PropsItem) {
  // Só esconde o botão depois da janela; quem garante o prazo é o banco.
  const [montadoEm] = useState(() => Date.now());
  const podeEditar = c.meu && !!c.criadoEm && montadoEm - Date.parse(c.criadoEm) < JANELA_EDICAO_MS;
  return (
    <div className={s.linha}>
      <Avatar nome={c.autor.nome} size={32} usuario={c.autor.usuario} />
      <div className={s.corpo}>
        <p className={s.quem}>
          <Link href={`/u/${c.autor.usuario}`} className={s.autor}><strong>{c.autor.nome}</strong> <span className={s.muted}>@{c.autor.usuario}</span></Link>
          <span className={s.muted}> · <time title={c.quandoAbsoluto || undefined}>{c.quando}</time>{c.editado ? " · editado" : ""}</span>
        </p>
        {/* Texto do usuário sempre como texto (React escapa); nunca como HTML. */}
        {editando ? (
          <EditorComentario inicial={c.texto} podeFicarVazio={!!c.figurinha} aoCancelar={aoCancelarEdicao} aoSalvar={aoSalvar} />
        ) : c.texto ? <p className={s.texto2}><TextoComMencoes texto={c.texto} mencionados={c.mencionados} /></p> : null}
        {c.figurinha ? (
          c.figurinha.url
            ? <FigurinhaImg url={c.figurinha.url} alt="Figurinha" somUrl={c.figurinha.somUrl} />
            : <p className={fs.removida}>Figurinha removida</p>
        ) : null}
        <div className={s.acoesComentario}>
          <CurtidaProvider tipo="comentario" alvoId={c.id} curtido={c.reacoes?.minha != null} total={c.reacoes?.contagens.reduce((a, x) => a + x.qtd, 0) ?? 0} reacoes={c.reacoes ?? { contagens: [], minha: null }}>
            <BarraReacoes temAlvo compacta />
          </CurtidaProvider>
          <Button variant="ghost" className={s.responder} onClick={aoResponder} aria-label={`Responder a ${c.autor.nome}`}>Responder</Button>
          {podeEditar && !editando ? <Button variant="ghost" className={s.responder} onClick={aoEditar} aria-label="Editar meu comentário">Editar</Button> : null}
        </div>
      </div>
      {c.meu ? (
        <IconButton label="Excluir meu comentário" variant="danger" icon={<IconTrash />} onClick={aoExcluir} />
      ) : (
        <BotaoDenunciar tipo="comentario" alvo={c.id} />
      )}
    </div>
  );
}

function EditorComentario({ inicial, podeFicarVazio, aoCancelar, aoSalvar }: { inicial: string; podeFicarVazio: boolean; aoCancelar: () => void; aoSalvar: (texto: string) => Promise<string | null> }) {
  const online = useOnline();
  const [valor, setValor] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const n = contar(valor);
  const passou = n > LIMITE_COMENTARIO;
  const vazio = valor.trim().length === 0 && !podeFicarVazio;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (salvando || passou || vazio) return;
    setSalvando(true);
    setErro(null);
    const r = await aoSalvar(valor).catch(() => MENSAGENS_EDICAO.indisponivel);
    // Deu certo: o item some do modo edição e este componente é desmontado; só reabilita se falhou.
    if (r) { setErro(r); setSalvando(false); }
  }

  return (
    <form onSubmit={(e) => void salvar(e)} className={s.form} noValidate>
      <label htmlFor="editar-comentario" className="sr-only">Editar comentário</label>
      <textarea
        id="editar-comentario"
        className={s.texto}
        rows={3}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        aria-describedby="contador-edicao"
        aria-invalid={passou || undefined}
        autoFocus
      />
      <div className={s.barra}>
        <span id="contador-edicao" className={s.contador} data-alerta={n >= LIMITE_COMENTARIO - 40 || undefined}>
          {n}/{LIMITE_COMENTARIO}{passou ? " · acima do limite" : ""}
        </span>
        <Button variant="secondary" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
        <Button type="submit" loading={salvando} disabled={vazio || passou || !online}>{online ? "Salvar" : "Sem conexão"}</Button>
      </div>
      <p role="alert" className={erro ? s.erro : "sr-only"}>{erro}</p>
    </form>
  );
}
