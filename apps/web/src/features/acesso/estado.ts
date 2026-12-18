// Estado devolvido pelas Server Actions dos formulários (useActionState).
export type EstadoForm = {
  erro?: string;
  // pedido de recuperação aceito (resposta igual exista a conta ou não)
  enviado?: boolean;
  campos?: Partial<Record<string, string>>;
  // redefinição de senha: a conta usa 2FA e falta o código
  pedeCodigo?: boolean;
  // 2FA: dados do fator recém-criado
  fatorId?: string;
  qr?: string;
  segredo?: string;
  // convite criado/reemitido: caminho relativo (o link completo é montado no navegador)
  caminhoConvite?: string;
  emailConvite?: string;
};
