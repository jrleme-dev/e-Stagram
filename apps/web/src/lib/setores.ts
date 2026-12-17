// Setores da empresa oferecidos na escolha (perfil e convite). Mesma lista no app Android (ValidacaoPerfil.SETORES).
export const SETORES = ["DS", "TI", "SUP", "COM", "DP", "DH", "VEN"] as const;
export type Setor = (typeof SETORES)[number];
export const ehSetor = (v: string): v is Setor => (SETORES as readonly string[]).includes(v);
