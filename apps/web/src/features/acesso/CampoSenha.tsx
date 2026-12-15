"use client";

import { useState } from "react";
import { Input } from "@/components/ui";
import s from "./acesso.module.css";

// Campo de senha com "mostrar senha". Permite colar e gerenciadores de senha (autoComplete correto).
export function CampoSenha({ nome = "senha", label = "Senha", novo = false, dica }: { nome?: string; label?: string; novo?: boolean; dica?: string }) {
  const [ver, setVer] = useState(false);
  return (
    <div>
      <Input
        label={label}
        name={nome}
        type={ver ? "text" : "password"}
        autoComplete={novo ? "new-password" : "current-password"}
        required
        minLength={novo ? 8 : undefined}
        maxLength={72}
        hint={dica}
      />
      <label className={s.opcao} style={{ marginTop: 8 }}>
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
        <span>Mostrar senha</span>
      </label>
    </div>
  );
}
