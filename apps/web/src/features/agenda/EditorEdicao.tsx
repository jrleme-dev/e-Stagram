"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Banner, Button, Dialog, IconAlert, IconArrowDown, IconArrowUp, IconCheck, IconPlus, IconTrash, Input, Select, Textarea, useToast } from "@/components/ui";
import { publicarEdicao, salvarRascunho, type Motivo } from "./acoes";
import { Galeria } from "./Galeria";
import { Cabecalho, EdicaoLeitura } from "./Leitura";
import {
  blocoVazio, dadosDeEstado, edicaoDePrevia, itemVazio, novaChave, pendencias, quizVazio,
  type BlocoEd, type EstadoEditor, type ItemEd, type QuizEd,
} from "./rascunho";
import { dataCurta, hojeEmBrasilia, LIMITE_ALTERNATIVAS, LIMITE_ITENS, ROTULO_SECAO, somarDias, type SecaoItem, type TipoEdicao } from "./tipos";
import s from "./agenda.module.css";

type Props = { id: string; tipo: TipoEdicao; inicial: EstadoEditor };

const ERRO: Partial<Record<Motivo, string>> = {
  sem_permissao: "Você não tem mais permissão de editor. Nada foi publicado.",
  invalido: "O banco recusou algum campo (tamanho ou formato). Confira os textos e tente de novo.",
  data_invalida: "A data precisa estar entre os últimos 30 dias e amanhã.",
  limite: "Muitas ações seguidas. Aguarde um instante e tente de novo.",
  vazia: "A edição está vazia.",
  nao_encontrada: "Este rascunho não existe mais ou já foi publicado.",
};

function mover<T>(lista: T[], de: number, para: number): T[] {
  if (para < 0 || para >= lista.length) return lista;
  const copia = [...lista];
  const [x] = copia.splice(de, 1);
  copia.splice(para, 0, x);
  return copia;
}

export function EditorEdicao({ id, tipo, inicial }: Props) {
  const router = useRouter();
  const { avisar } = useToast();
  const [e, setE] = useState<EstadoEditor>(inicial);
  const [base, setBase] = useState(() => JSON.stringify(dadosDeEstado(inicial, tipo)));
  const [etapa, setEtapa] = useState<"conferencia" | "previa">("conferencia");
  const [salvando, setSalvando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [substituir, setSubstituir] = useState(false);
  const ocupado = useRef(false);

  const sujo = useMemo(() => JSON.stringify(dadosDeEstado(e, tipo)) !== base, [e, tipo, base]);
  const pend = useMemo(() => pendencias(e, tipo), [e, tipo]);
  const bloqueado = pend.some((p) => p.bloqueia);
  const hoje = hojeEmBrasilia();

  // Avisa ao sair com alterações não salvas (fechar a aba, recarregar). Navegação interna é por links normais.
  useEffect(() => {
    if (!sujo) return;
    const aoSair = (ev: BeforeUnloadEvent) => { ev.preventDefault(); };
    window.addEventListener("beforeunload", aoSair);
    return () => window.removeEventListener("beforeunload", aoSair);
  }, [sujo]);

  function alterar(parcial: Partial<EstadoEditor>) {
    setE((a) => ({ ...a, ...parcial }));
  }

  /** Salva o rascunho; devolve false se o banco recusou (a mensagem fica na tela). */
  async function salvar(silencioso = false): Promise<boolean> {
    if (ocupado.current) return false;
    ocupado.current = true;
    setSalvando(true);
    setErro(null);
    const dados = dadosDeEstado(e, tipo);
    const r = await salvarRascunho(id, dados).catch(() => null);
    ocupado.current = false;
    setSalvando(false);
    if (!r || !r.ok) {
      setErro(r ? (ERRO[r.motivo] ?? "Não foi possível salvar agora. O que você digitou continua aqui; tente de novo.") : "Sem conexão com o servidor. O que você digitou continua aqui; tente de novo.");
      return false;
    }
    setBase(JSON.stringify(dados));
    setAviso(r.linksDescartados > 0 ? `${r.linksDescartados} ${r.linksDescartados === 1 ? "link fora do Núcleo foi descartado" : "links fora do Núcleo foram descartados"}.` : null);
    if (!silencioso) avisar("Rascunho salvo.");
    return true;
  }

  async function publicar(comSubstituicao: boolean) {
    if (publicando) return;
    setPublicando(true);
    setErro(null);
    const salvo = await salvar(true);
    if (!salvo) { setPublicando(false); setConfirmar(false); setSubstituir(false); return; }
    const r = await publicarEdicao(id, comSubstituicao).catch(() => null);
    if (r?.ok) {
      avisar(r.substituida ? "Edição substituída." : "Edição publicada.");
      router.push(`/agenda/${r.id}`);
      router.refresh();
      return;
    }
    setPublicando(false);
    if (r && !r.ok && r.motivo === "data_ocupada") {
      setConfirmar(false);
      setSubstituir(true);
      return;
    }
    setConfirmar(false);
    setSubstituir(false);
    setErro(r && !r.ok ? (ERRO[r.motivo] ?? "Não foi possível publicar agora. O rascunho foi salvo; tente de novo.") : "Sem conexão com o servidor. O rascunho foi salvo; tente publicar de novo.");
  }

  // ---- Itens (clipping, saúde, outros) ----
  function setItem(chave: string, parcial: Partial<ItemEd>) {
    alterar({ itens: e.itens.map((i) => (i.chave === chave ? { ...i, ...parcial } : i)) });
  }
  function moverItem(chave: string, secao: SecaoItem, delta: -1 | 1) {
    const daSecao = e.itens.map((i, idx) => ({ i, idx })).filter((x) => x.i.secao === secao);
    const pos = daSecao.findIndex((x) => x.i.chave === chave);
    const alvo = daSecao[pos + delta];
    if (!alvo) return;
    alterar({ itens: mover(e.itens, daSecao[pos].idx, alvo.idx) });
  }
  function ListaItens({ secao }: { secao: SecaoItem }) {
    const lista = e.itens.filter((i) => i.secao === secao);
    return (
      <section className={s.cartao} aria-labelledby={`ed-${secao}`}>
        <div className={s.secaoCab}>
          <div>
            <h2 className={s.secaoTitulo} id={`ed-${secao}`}>{secao === "clipping" ? ROTULO_SECAO.clipping : secao === "saude" ? ROTULO_SECAO.saude : ROTULO_SECAO.outros}</h2>
            <p className={s.secaoSub}>{lista.length} {lista.length === 1 ? "item" : "itens"}</p>
          </div>
        </div>
        {lista.map((i, n) => (
          <div key={i.chave} className={s.itemEd}>
            <div className={s.itemCab}>
              <strong>Item {n + 1}</strong>
              <div className={s.itemAcoes}>
                <button type="button" className={s.mini} onClick={() => moverItem(i.chave, secao, -1)} disabled={n === 0} aria-label={`Subir o item ${n + 1}`}><IconArrowUp size={20} /></button>
                <button type="button" className={s.mini} onClick={() => moverItem(i.chave, secao, 1)} disabled={n === lista.length - 1} aria-label={`Descer o item ${n + 1}`}><IconArrowDown size={20} /></button>
                <button type="button" className={`${s.mini} ${s.miniPerigo}`} onClick={() => alterar({ itens: e.itens.filter((x) => x.chave !== i.chave) })} aria-label={`Remover o item ${n + 1}`}><IconTrash size={20} /></button>
              </div>
            </div>
            <Input label="Título" value={i.titulo} maxLength={300} onChange={(ev) => setItem(i.chave, { titulo: ev.target.value })} />
            <div className={s.duplo}>
              <Input label="Fonte" value={i.fonte} maxLength={120} onChange={(ev) => setItem(i.chave, { fonte: ev.target.value })} hint="Ex.: Portal G1" />
              <Input label="Link do Núcleo" value={i.link} maxLength={500} inputMode="url" onChange={(ev) => setItem(i.chave, { link: ev.target.value })} hint="Só https://nucleo.grupocriar.com.br/…" />
            </div>
            <Textarea label="Resumo" rows={3} value={i.resumo} maxLength={1500} onChange={(ev) => setItem(i.chave, { resumo: ev.target.value })} />
            <label className={s.marcar}>
              <input type="checkbox" checked={i.destaque} onChange={(ev) => setItem(i.chave, { destaque: ev.target.checked })} />
              <span>Destaque (fundo escuro no PDF original)</span>
            </label>
          </div>
        ))}
        <div style={{ marginTop: "var(--space-3)" }}>
          <Button variant="secondary" disabled={e.itens.length >= LIMITE_ITENS} onClick={() => alterar({ itens: [...e.itens, itemVazio(secao)] })}><IconPlus size={20} /> Adicionar item</Button>
        </div>
      </section>
    );
  }

  // ---- Blocos da Especial ----
  function setBloco(chave: string, parcial: Partial<BlocoEd>) {
    alterar({ corpo: e.corpo.map((b) => (b.chave === chave ? { ...b, ...parcial } : b)) });
  }
  function EditorBloco({ b, n }: { b: BlocoEd; n: number }) {
    const nome = { paragrafo: "Parágrafo", titulo: "Título", lista: "Lista", tabela: "Tabela" }[b.tipo];
    return (
      <div className={s.itemEd}>
        <div className={s.itemCab}>
          <strong>Bloco {n + 1}: {nome}</strong>
          <div className={s.itemAcoes}>
            <button type="button" className={s.mini} onClick={() => alterar({ corpo: mover(e.corpo, n, n - 1) })} disabled={n === 0} aria-label={`Subir o bloco ${n + 1}`}><IconArrowUp size={20} /></button>
            <button type="button" className={s.mini} onClick={() => alterar({ corpo: mover(e.corpo, n, n + 1) })} disabled={n === e.corpo.length - 1} aria-label={`Descer o bloco ${n + 1}`}><IconArrowDown size={20} /></button>
            <button type="button" className={`${s.mini} ${s.miniPerigo}`} onClick={() => alterar({ corpo: e.corpo.filter((x) => x.chave !== b.chave) })} aria-label={`Remover o bloco ${n + 1}`}><IconTrash size={20} /></button>
          </div>
        </div>
        {b.tipo === "paragrafo" ? <Textarea label="Texto" rows={5} value={b.texto} maxLength={4000} onChange={(ev) => setBloco(b.chave, { texto: ev.target.value })} /> : null}
        {b.tipo === "titulo" ? (
          <div className={s.duplo}>
            <Input label="Título" value={b.texto} maxLength={160} onChange={(ev) => setBloco(b.chave, { texto: ev.target.value })} />
            <Select label="Nível" value={String(b.nivel)} onChange={(ev) => setBloco(b.chave, { nivel: ev.target.value === "3" ? 3 : 2 })}>
              <option value="2">Título de seção</option>
              <option value="3">Subtítulo</option>
            </Select>
          </div>
        ) : null}
        {b.tipo === "lista" ? <Textarea label="Itens da lista" hint="Um item por linha." rows={5} value={b.itensTexto} onChange={(ev) => setBloco(b.chave, { itensTexto: ev.target.value })} /> : null}
        {b.tipo === "tabela" ? <EditorTabela b={b} /> : null}
      </div>
    );
  }
  function EditorTabela({ b }: { b: BlocoEd }) {
    const ncol = b.colunas.length;
    return (
      <div className={s.tabelaEd}>
        <div className={s.linhaEd} role="group" aria-label="Cabeçalhos da tabela">
          {b.colunas.map((c, j) => (
            <Input key={j} label={`Coluna ${j + 1}`} value={c} maxLength={80} onChange={(ev) => setBloco(b.chave, { colunas: b.colunas.map((x, k) => (k === j ? ev.target.value : x)) })} />
          ))}
        </div>
        {b.linhas.map((l, i) => (
          <div key={i} className={s.linhaEd} role="group" aria-label={`Linha ${i + 1}`}>
            {l.map((c, j) => (
              <Textarea key={j} label={`Linha ${i + 1}, ${b.colunas[j] || `coluna ${j + 1}`}`} rows={2} value={c} maxLength={800}
                onChange={(ev) => setBloco(b.chave, { linhas: b.linhas.map((r, k) => (k === i ? r.map((x, m) => (m === j ? ev.target.value : x)) : r)) })} />
            ))}
          </div>
        ))}
        <div className={s.itemAcoes}>
          <button type="button" className={s.mini} disabled={b.linhas.length >= 40} onClick={() => setBloco(b.chave, { linhas: [...b.linhas, Array(ncol).fill("")] })}><IconPlus size={20} /> Linha</button>
          <button type="button" className={s.mini} disabled={b.linhas.length <= 1} onClick={() => setBloco(b.chave, { linhas: b.linhas.slice(0, -1) })}>Remover última linha</button>
          <button type="button" className={s.mini} disabled={ncol >= 4} onClick={() => setBloco(b.chave, { colunas: [...b.colunas, `Coluna ${ncol + 1}`], linhas: b.linhas.map((l) => [...l, ""]) })}><IconPlus size={20} /> Coluna</button>
          <button type="button" className={s.mini} disabled={ncol <= 2} onClick={() => setBloco(b.chave, { colunas: b.colunas.slice(0, -1), linhas: b.linhas.map((l) => l.slice(0, -1)) })}>Remover última coluna</button>
        </div>
      </div>
    );
  }

  // ---- Prévia (mesmos componentes da leitura) ----
  if (etapa === "previa") {
    const previa = edicaoDePrevia(e, tipo, id);
    return (
      <div className={s.pagina}>
        <ol className={s.etapas} aria-label="Etapas">
          <li data-n="1">Conferência</li>
          <li data-n="2" aria-current="step">Prévia e publicação</li>
        </ol>
        <Banner>Assim os membros vão ler. O gabarito do quiz não aparece na leitura, e o quiz aqui não recebe respostas.</Banner>
        <Cabecalho edicao={previa} />
        <div className={s.principal}><EdicaoLeitura edicao={previa} previa /></div>
        <div className={s.barraEditor}>
          <Button variant="secondary" onClick={() => setEtapa("conferencia")} disabled={publicando}>Voltar e editar</Button>
          <span className={s.espaco} />
          <Button onClick={() => setConfirmar(true)} disabled={bloqueado} loading={publicando}>Publicar</Button>
        </div>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ?? ""}</p>
        <Dialog
          aberto={confirmar} onFechar={() => !publicando && setConfirmar(false)} titulo="Publicar esta edição?"
          acoes={<><Button variant="secondary" onClick={() => setConfirmar(false)} disabled={publicando}>Cancelar</Button><Button onClick={() => void publicar(false)} loading={publicando}>Publicar agora</Button></>}
        >
          <p>“{previa.titulo}” ({dataCurta(e.data)}) vai ao ar para todos os membros, com aviso no sino. Depois de publicada, só dá para trocar o conteúdo com “Substituir”.</p>
        </Dialog>
        <Dialog
          aberto={substituir} onFechar={() => !publicando && setSubstituir(false)} titulo="Já existe uma Diária nesta data"
          acoes={<><Button variant="secondary" onClick={() => setSubstituir(false)} disabled={publicando}>Cancelar</Button><Button variant="danger" onClick={() => void publicar(true)} loading={publicando}>Substituir</Button></>}
        >
          <p>A Agenda Diária de {dataCurta(e.data)} já está publicada. Substituir troca o conteúdo dela por este (a edição e os avisos continuam os mesmos). Quem já respondeu ao quiz mantém a resposta, e os acertos são recalculados se o gabarito mudou; se o quiz sair, as respostas dele somem. Cancelar mantém a edição que está no ar.</p>
        </Dialog>
      </div>
    );
  }

  // ---- Conferência ----
  return (
    <div className={s.pagina}>
      <ol className={s.etapas} aria-label="Etapas">
        <li data-n="1" aria-current="step">Conferência</li>
        <li data-n="2">Prévia e publicação</li>
      </ol>
      <div className={s.editorGrade}>
        <div className={s.principal}>
          <section className={s.cartao} aria-labelledby="ed-dados">
            <div className={s.secaoCab}><h2 className={s.secaoTitulo} id="ed-dados">Dados da edição</h2></div>
            <div className={s.campos}>
              <Input label="Título" value={e.titulo} maxLength={160} onChange={(ev) => alterar({ titulo: ev.target.value })} />
              {tipo === "especial" ? <Input label="Subtítulo (opcional)" value={e.subtitulo} maxLength={240} onChange={(ev) => alterar({ subtitulo: ev.target.value })} /> : null}
              <Input label="Data" type="date" value={e.data} min={somarDias(hoje, -29)} max={somarDias(hoje, 1)} onChange={(ev) => alterar({ data: ev.target.value })} />
            </div>
          </section>

          {tipo === "diaria" ? (
            <>
              <section className={s.cartao} aria-labelledby="ed-hoje">
                <div className={s.secaoCab}><h2 className={s.secaoTitulo} id="ed-hoje">{ROTULO_SECAO.hoje}</h2></div>
                <Galeria edicao={id} fotos={e.fotos ?? []} alterar={(fotos) => alterar({ fotos })} />
                <div className={s.campos}>
                  <p className={s.mudo}>Indicadores são opcionais: só preencha números e rótulos que você conferiu no PDF.</p>
                  {e.indicadores.map((i, n) => (
                    <div key={i.chave} className={s.itemEd}>
                      <div className={s.itemCab}>
                        <strong>Indicador {n + 1}</strong>
                        <button type="button" className={`${s.mini} ${s.miniPerigo}`} onClick={() => alterar({ indicadores: e.indicadores.filter((x) => x.chave !== i.chave) })} aria-label={`Remover o indicador ${n + 1}`}><IconTrash size={20} /></button>
                      </div>
                      <div className={s.duplo}>
                        <Input label="Rótulo" value={i.rotulo} maxLength={80} onChange={(ev) => alterar({ indicadores: e.indicadores.map((x) => (x.chave === i.chave ? { ...x, rotulo: ev.target.value } : x)) })} hint="Ex.: Atendimentos hoje" />
                        <Input label="Valor" value={i.valor} maxLength={40} onChange={(ev) => alterar({ indicadores: e.indicadores.map((x) => (x.chave === i.chave ? { ...x, valor: ev.target.value } : x)) })} hint="Ex.: 142" />
                      </div>
                    </div>
                  ))}
                  <div><Button variant="secondary" disabled={e.indicadores.length >= 8} onClick={() => alterar({ indicadores: [...e.indicadores, { chave: novaChave(), rotulo: "", valor: "" }] })}><IconPlus size={20} /> Adicionar indicador</Button></div>
                  <Textarea label="Texto de Hoje" rows={7} value={e.hojeTexto} onChange={(ev) => alterar({ hojeTexto: ev.target.value })} hint="Separe os parágrafos com uma linha em branco." />
                </div>
              </section>
              <ListaItens secao="clipping" />
              <ListaItens secao="saude" />
              <ListaItens secao="outros" />
              <section className={s.cartao} aria-labelledby="ed-quiz">
                <div className={s.secaoCab}><h2 className={s.secaoTitulo} id="ed-quiz">{ROTULO_SECAO.quiz}</h2></div>
                {e.quiz === null ? (
                  <Button variant="secondary" onClick={() => alterar({ quiz: quizVazio() })}><IconPlus size={20} /> Adicionar quiz</Button>
                ) : (
                  <QuizEditor q={e.quiz} alterar={(q) => alterar({ quiz: q })} />
                )}
              </section>
            </>
          ) : (
            <section className={s.cartao} aria-labelledby="ed-corpo">
              <div className={s.secaoCab}><h2 className={s.secaoTitulo} id="ed-corpo">Conteúdo</h2></div>
              <p className={s.mudo}>Monte a matéria em blocos, na ordem de leitura. As fotos da Especial ainda não estão disponíveis nesta versão.</p>
              {e.corpo.map((b, n) => <EditorBloco key={b.chave} b={b} n={n} />)}
              <div className={s.itemAcoes} style={{ marginTop: "var(--space-3)" }}>
                {(["titulo", "paragrafo", "lista", "tabela"] as const).map((t) => (
                  <button key={t} type="button" className={s.mini} disabled={e.corpo.length >= 60} onClick={() => alterar({ corpo: [...e.corpo, blocoVazio(t)] })}>
                    <IconPlus size={20} /> {t === "titulo" ? "Título" : t === "paragrafo" ? "Parágrafo" : t === "lista" ? "Lista" : "Tabela"}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className={s.rail} aria-label="Pendências">
          <section className={s.painel}>
            <h2>Conferência</h2>
            <p className={s.texto}>{sujo ? "Há alterações não salvas." : "Tudo salvo."}</p>
            {pend.length === 0 ? <p className={s.texto}><IconCheck size={20} /> Nada pendente.</p> : (
              <ul className={s.pendencias} aria-label="Pendências da edição">
                {pend.map((p, i) => (
                  <li key={i} className={p.bloqueia ? s.pendBloqueia : s.pendAviso}><IconAlert size={20} /><span><strong>{p.bloqueia ? "Bloqueio" : "Aviso"}</strong> · {p.texto}</span></li>
                ))}
              </ul>
            )}
            {aviso ? <p className={s.erro} role="status">{aviso}</p> : null}
          </section>
        </aside>
      </div>
      <div className={s.barraEditor}>
        <Button variant="secondary" onClick={() => void salvar()} loading={salvando} disabled={!sujo}>Salvar rascunho</Button>
        <span className={s.espaco} />
        <Button onClick={() => { void (async () => { if (!sujo || (await salvar(true))) setEtapa("previa"); })(); }} disabled={bloqueado || salvando}>Prévia e publicar</Button>
      </div>
      <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ?? ""}</p>
    </div>
  );
}

function QuizEditor({ q, alterar }: { q: QuizEd; alterar: (q: QuizEd | null) => void }) {
  const letraDe = (i: number) => String.fromCharCode(65 + i);
  return (
    <div className={s.campos}>
      <Textarea label="Pergunta" rows={3} value={q.pergunta} maxLength={500} onChange={(ev) => alterar({ ...q, pergunta: ev.target.value })} />
      <fieldset className={s.quizForm}>
        <legend className={s.rotulo}>Alternativas (marque a correta)</legend>
        {q.alternativas.map((a, i) => (
          <div key={i} className={s.itemEd}>
            <div className={s.itemCab}>
              <label className={s.marcar}>
                <input type="radio" name="correta" checked={q.correta === i} onChange={() => alterar({ ...q, correta: i })} />
                <span>Alternativa {letraDe(i)}{q.correta === i ? " (correta, só editor vê)" : ""}</span>
              </label>
              <button
                type="button" className={`${s.mini} ${s.miniPerigo}`} disabled={q.alternativas.length <= 2}
                onClick={() => alterar({ ...q, alternativas: q.alternativas.filter((_, k) => k !== i), correta: q.correta === i ? 0 : q.correta > i ? q.correta - 1 : q.correta })}
                aria-label={`Remover a alternativa ${letraDe(i)}`}
              ><IconTrash size={20} /></button>
            </div>
            <Input label="Texto" value={a} maxLength={300} onChange={(ev) => alterar({ ...q, alternativas: q.alternativas.map((x, k) => (k === i ? ev.target.value : x)) })} />
          </div>
        ))}
      </fieldset>
      <div className={s.itemAcoes}>
        <button type="button" className={s.mini} disabled={q.alternativas.length >= LIMITE_ALTERNATIVAS} onClick={() => alterar({ ...q, alternativas: [...q.alternativas, ""] })}><IconPlus size={20} /> Alternativa</button>
        <button type="button" className={`${s.mini} ${s.miniPerigo}`} onClick={() => alterar(null)}>Remover quiz</button>
      </div>
      <Textarea label="Explicação (opcional, aparece depois da resposta)" rows={2} value={q.explicacao} maxLength={600} onChange={(ev) => alterar({ ...q, explicacao: ev.target.value })} />
    </div>
  );
}
