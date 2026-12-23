// Quem pode o quê no e-Stagram além do papel de membro (ticket 52): criar Eventos e publicar a Agenda.
// As duas permissões moram em tabelas diferentes do banco; a tela de Administração mostra uma pessoa por linha.
// Sem "server-only": serve ao servidor, ao navegador e aos testes.

export type Permissao = "eventos" | "agenda";
export const PERMISSOES: readonly Permissao[] = ["eventos", "agenda"];
export const ROTULO_PERMISSAO: Record<Permissao, string> = { eventos: "Criar eventos", agenda: "Agenda diária" };

export type ConcessaoBruta = { perfilId: string; usuario: string; nome: string; concedidoEm: string };
export type PessoaComPermissoes = {
  perfilId: string;
  usuario: string;
  nome: string;
  /** Quando cada permissão foi concedida (ISO); ausente = a pessoa não tem. */
  desde: Partial<Record<Permissao, string>>;
};

/** Junta as duas listas por pessoa e ordena por nome (sem acento nem caixa), depois por @usuário. */
export function juntarPermissoes(eventos: readonly ConcessaoBruta[], agenda: readonly ConcessaoBruta[]): PessoaComPermissoes[] {
  const mapa = new Map<string, PessoaComPermissoes>();
  const somar = (lista: readonly ConcessaoBruta[], p: Permissao) => {
    for (const c of lista) {
      const atual = mapa.get(c.perfilId) ?? { perfilId: c.perfilId, usuario: c.usuario, nome: c.nome, desde: {} };
      atual.desde[p] = c.concedidoEm;
      mapa.set(c.perfilId, atual);
    }
  };
  somar(eventos, "eventos");
  somar(agenda, "agenda");
  const chave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return [...mapa.values()].sort((a, b) => chave(a.nome).localeCompare(chave(b.nome), "pt-BR") || a.usuario.localeCompare(b.usuario));
}

export type ResultadoConceder = { ok: boolean; motivo?: "invalido" | "nao_encontrado" | "indisponivel" };

/** Frase única para o resultado de conceder uma ou mais permissões (a primeira falha decide a mensagem). */
export function mensagemConcessao(pedidas: readonly Permissao[], resultados: readonly ResultadoConceder[]): { ok: boolean; texto: string } {
  if (pedidas.length === 0) return { ok: false, texto: "Marque ao menos uma permissão." };
  const falha = resultados.find((r) => !r.ok);
  if (!falha) return { ok: true, texto: pedidas.length === 1 ? "Permissão concedida." : "Permissões concedidas." };
  const base = falha.motivo === "invalido" ? "Informe um @usuário válido."
    : falha.motivo === "nao_encontrado" ? "Não há membro ativo com esse @usuário."
    : "Não foi possível agora. Tente de novo.";
  const deuCerto = resultados.some((r) => r.ok);
  return { ok: false, texto: deuCerto ? `${base} Uma das permissões foi concedida; confira a lista.` : base };
}
