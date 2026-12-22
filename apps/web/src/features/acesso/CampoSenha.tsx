"use client";

import Link from "next/link";
import { useState } from "react";
import { IconEye, IconEyeOff, IconLock } from "@/components/ui";
import { CampoAuth } from "./CampoAuth";
import s from "./acesso.module.css";

// Campo de senha com botão de visibilidade dentro do campo (alvo de 44 px). Permite colar e gerenciadores de senha.
export function CampoSenha({ nome = "senha", label = "Senha", novo = false, dica, erro, esqueceu = false }: { nome?: string; label?: string; novo?: boolean; dica?: string; erro?: string; esqueceu?: boolean }) {
  const [ver, setVer] = useState(false);
  return (
    <CampoAuth
      rotulo={label}
      icone={<IconLock size={20} />}
      acaoRotulo={esqueceu ? <Link href="/esqueci-senha" className={s.linkTexto}>Esqueceu sua senha?</Link> : undefined}
      name={nome}
      type={ver ? "text" : "password"}
      autoComplete={novo ? "new-password" : "current-password"}
      placeholder={novo ? undefined : "Digite sua senha"}
      required
      minLength={novo ? 8 : undefined}
      maxLength={72}
      dica={dica}
      erro={erro}
      fim={
        <button type="button" className={s.verSenha} onClick={() => setVer((v) => !v)} aria-pressed={ver} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} title={ver ? "Ocultar senha" : "Mostrar senha"}>
          {ver ? <IconEyeOff size={20} /> : <IconEye size={20} />}
        </button>
      }
    />
  );
}
