import { Input } from "@/components/ui";
import s from "./acesso.module.css";

// Código TOTP: um único campo semântico (aceita colar e preenchimento automático do SO), visual espaçado.
export function CampoCodigo() {
  return (
    <Input
      label="Código de 6 dígitos"
      name="codigo"
      className={s.codigo}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      maxLength={7}
      required
      autoFocus
    />
  );
}
