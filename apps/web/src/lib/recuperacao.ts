// Sessão de recuperação de senha: criada ao confirmar o código (ou o link) enviado ao e-mail. Vale por 15 minutos.
export const JANELA_RECUPERACAO_S = 15 * 60;

type Amr = { method?: string; timestamp?: number }[];

// A sessão veio de uma verificação de código/link (amr "otp") feita há menos de 15 minutos?
export function sessaoDeRecuperacaoRecente(amr: unknown, agoraS: number): boolean {
  if (!Array.isArray(amr)) return false;
  return (amr as Amr).some((a) => a?.method === "otp" && typeof a.timestamp === "number" && a.timestamp <= agoraS + 60 && agoraS - a.timestamp < JANELA_RECUPERACAO_S);
}

type ClienteComClaims = { auth: { getClaims: () => Promise<{ data: { claims?: { amr?: unknown } } | null }> } };

// Lê a sessão atual e diz se ela veio de um código/link de recuperação recente.
export async function haSessaoDeRecuperacao(supabase: ClienteComClaims): Promise<boolean> {
  const { data } = await supabase.auth.getClaims();
  return sessaoDeRecuperacaoRecente(data?.claims?.amr, Math.floor(Date.now() / 1000));
}
