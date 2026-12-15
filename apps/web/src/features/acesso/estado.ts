// Estado devolvido pelas Server Actions dos formulários (useActionState).
export type EstadoForm = {
  erro?: string;
  campos?: Partial<Record<string, string>>;
  // 2FA: dados do fator recém-criado
  fatorId?: string;
  qr?: string;
  segredo?: string;
  // convite criado/reemitido: caminho relativo (o link completo é montado no navegador)
  caminhoConvite?: string;
  emailConvite?: string;
};
