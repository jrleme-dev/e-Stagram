// Dados FICTÍCIOS só para a prévia de interface. Nenhuma pessoa real; nada vem do banco.
export type PessoaFicticia = { id: string; nome: string; usuario: string; cargo?: string };
export type PostFicticio = {
  id: string;
  autor: PessoaFicticia;
  texto: string;
  quando: string;
  quandoAbsoluto: string;
  editado?: boolean;
  midias: Array<{ alt?: string }>;
  curtidas: number;
  comentarios: number;
  curtido?: boolean;
};

export const PESSOAS: PessoaFicticia[] = [
  { id: "p1", nome: "Ana Prado", usuario: "ana.prado", cargo: "Design" },
  { id: "p2", nome: "Bruno Teixeira", usuario: "bruno_t", cargo: "Engenharia" },
  { id: "p3", nome: "Carla Mendonça", usuario: "carla_m" },
  { id: "p4", nome: "Diego Ramos", usuario: "diegoramos", cargo: "Suporte" },
];

export const POSTS: PostFicticio[] = [
  {
    id: "1",
    autor: PESSOAS[0],
    texto: "Primeira fatia de design do e-Stagram no ar. Tokens, tema claro e escuro e componentes base prontos para revisão.",
    quando: "há 2 h",
    quandoAbsoluto: "15 de dezembro de 2026, 13:40",
    midias: [{ alt: "Captura da tela do feed em tema escuro" }, { alt: "Rascunho de componentes em papel" }],
    curtidas: 24,
    comentarios: 5,
    curtido: true,
  },
  {
    id: "2",
    autor: PESSOAS[1],
    texto: "PWA instalável é o próximo passo depois das interações.\nQuem quiser testar o modo offline me avisa.",
    quando: "há 4 h",
    quandoAbsoluto: "15 de dezembro de 2026, 11:12",
    editado: true,
    midias: [],
    curtidas: 8,
    comentarios: 2,
  },
  {
    id: "3",
    autor: PESSOAS[2],
    texto: "Teste de texto longo com um endereço muito grande para conferir a quebra de linha: https://exemplo.invalid/um/caminho/extremamente/longo/que/nao/deve/estourar/o/cartao/nem/gerar/rolagem/horizontal",
    quando: "ontem",
    quandoAbsoluto: "14 de dezembro de 2026, 17:03",
    midias: [{ alt: "Foto 1" }, { alt: "Foto 2" }, { alt: "Foto 3" }, { alt: "Foto 4" }],
    curtidas: 3,
    comentarios: 0,
  },
];
