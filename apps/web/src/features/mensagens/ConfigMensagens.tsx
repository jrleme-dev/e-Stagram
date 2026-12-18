"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { definirConfirmarLeitura, desbloquearPerfil } from "./acoes";
import { FRASE_ERRO } from "./tipos";
import s from "./mensagens.module.css";

type Bloqueado = { id: string; usuario: string; nome: string };

export function ConfigMensagens({ confirmarLeitura, bloqueados }: { confirmarLeitura: boolean; bloqueados: Bloqueado[] }) {
  const [visto, setVisto] = useState(confirmarLeitura);
  const [lista, setLista] = useState(bloqueados);
  const [erro, setErro] = useState<string | null>(null);

  async function alternar(valor: boolean) {
    setErro(null);
    const r = await definirConfirmarLeitura(valor).catch(() => null);
    if (r?.ok) setVisto(valor);
    else setErro(FRASE_ERRO.rede);
  }

  async function desbloquear(b: Bloqueado) {
    setErro(null);
    const r = await desbloquearPerfil(b.id).catch(() => null);
    if (r?.ok) setLista((l) => l.filter((x) => x.id !== b.id));
    else setErro(FRASE_ERRO.rede);
  }

  return (
    <div className={s.config}>
      <label className={s.opcao}>
        <input type="checkbox" checked={visto} onChange={(e) => void alternar(e.target.checked)} />
        <span>
          Mostrar “visto” nas mensagens. Se você desligar, também deixa de ver quando os outros leram as suas.
        </span>
      </label>
      <div>
        <h3>Pessoas bloqueadas</h3>
        {lista.length === 0 ? (
          <p className={s.mini}>Você não bloqueou ninguém.</p>
        ) : (
          <ul className={s.bloqueados}>
            {lista.map((b) => (
              <li key={b.id} className={s.bloqueado}>
                <span>{b.nome} (@{b.usuario})</span>
                <Button variant="secondary" onClick={() => void desbloquear(b)} aria-label={`Desbloquear ${b.nome}`}>Desbloquear</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
    </div>
  );
}
