"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FotoAgenda } from "./tipos";
import s from "./agenda.module.css";

type Props = { edicao: string; fotos: FotoAgenda[]; alterar?: (fotos: FotoAgenda[]) => void };

function Imagem({ edicao, foto, indice }: { edicao: string; foto: FotoAgenda; indice: number }) {
  const [erro, setErro] = useState(false);
  if (erro) return <span role="status" className={s.mudo}>Imagem indisponível</span>;
  // A otimização pública de imagens não deve armazenar nem buscar este conteúdo privado.
  return <Image src={`/agenda-fotos/${edicao}/${foto.id}`} unoptimized alt={foto.legenda || `Foto ${indice + 1} do PDF`}
    width={900} height={foto.vertical ? 810 : 390} onError={() => setErro(true)} />;
}

export function Galeria({ edicao, fotos, alterar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const [indice, setIndice] = useState(0);
  const lista = alterar ? fotos : fotos.filter((f) => f.incluir);
  if (!lista.length) return null;
  const atual = lista[indice] ?? lista[0]!;
  const navegar = (passo: number) => setIndice((i) => (i + passo + lista.length) % lista.length);
  function mudar(id: string, valores: Partial<FotoAgenda>) {
    alterar?.(fotos.map((f) => f.id === id ? { ...f, ...valores } : f));
  }
  function mover(de: number, para: number) {
    const copia = fotos.slice();
    copia.splice(para, 0, ...copia.splice(de, 1));
    alterar?.(copia);
  }
  function figura(f: FotoAgenda, i: number) {
    return (
      <figure key={f.id} className={`${s.foto} ${f.vertical ? s.fotoVertical : s.fotoFaixa}`}>
        <button className={s.abrirFoto} type="button" aria-label={`Ampliar foto ${i + 1}: ${f.legenda}`}
          onClick={() => { setIndice(i); janela.current?.showModal(); }}>
          <Imagem edicao={edicao} foto={f} indice={i} />
        </button>
        {!alterar && <figcaption>{f.legenda}</figcaption>}
      </figure>
    );
  }
  return (
    <div className={s.galeria}>
      <div className={s.galeriaCab}>
        <h3>Fotos do dia</h3>
        <span className={s.selo}>{alterar ? `${fotos.filter((f) => f.incluir).length} de ${lista.length}` : lista.length}</span>
        <small>Selecione para ampliar</small>
      </div>
      {alterar ? (
        <div className={s.campos}>
          <p className={s.texto}>Confira a imagem inteira, inclusive as bordas. Só as selecionadas serão publicadas. As demais serão descartadas ao publicar.</p>
          {lista.map((f, i) => (
            <div className={s.editarFoto} key={f.id}>
              {figura(f, i)}
              <div className={s.campos}>
                <label className={s.marcar}><input type="checkbox" checked={f.incluir} onChange={(e) => mudar(f.id, { incluir: e.target.checked })} /> Incluir foto {i + 1}</label>
                <label className={s.rotulo}>Legenda da foto {i + 1}
                  <input className={s.entrada} value={f.legenda} maxLength={240} required={f.incluir} onChange={(e) => mudar(f.id, { legenda: e.target.value })} />
                </label>
                <div className={s.itemAcoes}>
                  <button className={s.mini} type="button" disabled={!i} onClick={() => mover(i, i - 1)} aria-label={`Subir foto ${i + 1}`}>↑ Subir</button>
                  <button className={s.mini} type="button" disabled={i === lista.length - 1} onClick={() => mover(i, i + 1)} aria-label={`Descer foto ${i + 1}`}>↓ Descer</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : <div className={s.mosaico}>{lista.map(figura)}</div>}
      <dialog ref={janela} className={s.janelaFoto} aria-label="Fotos do dia" onKeyDown={(e) => {
        if (e.key === "ArrowLeft") navegar(-1);
        if (e.key === "ArrowRight") navegar(1);
      }}>
        <div className={s.controlesFoto}>
          <strong aria-live="polite">Foto {indice + 1} de {lista.length}</strong>
          <button className={s.botao} type="button" onClick={() => janela.current?.close()}>Fechar</button>
        </div>
        <Imagem key={atual.id} edicao={edicao} foto={atual} indice={indice} />
        <p>{atual.legenda}</p>
        {lista.length > 1 && <div className={s.controlesFoto}>
          <button type="button" className={s.botao} onClick={() => navegar(-1)}>← Anterior</button>
          <button type="button" className={s.botao} onClick={() => navegar(1)}>Próxima →</button>
        </div>}
      </dialog>
    </div>
  );
}
