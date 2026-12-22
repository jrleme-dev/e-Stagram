import assert from "node:assert/strict";
import test from "node:test";
import { diariaDeExemplo, especialDeExemplo, pdfSintetico } from "./sintetico.ts";
import { ErroPdf, LIMITES_PDF } from "./modelo.ts";
import { validarBytes } from "./validar.ts";
import { extrairPaginas } from "./extrair.ts";
import { lerPdfAgenda } from "./ler.ts";
import { emendarLinhas } from "./linhas.ts";
import { dataDoNomeDeArquivo } from "./resultado.ts";

const codigo = async (f: () => Promise<unknown> | unknown) => {
  try { await f(); } catch (e) { return e instanceof ErroPdf ? e.codigo : `outro:${String(e)}`; }
  return "sem_erro";
};
const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

test("emendarLinhas: hífen de quebra, siglas, compostos e travessão", () => {
  assert.equal(emendarLinhas(["o número cres-", "ce muito"]).texto, "o número cresce muito");
  assert.equal(emendarLinhas(["Auditoria de-", "zenove aulas"]).texto, "Auditoria dezenove aulas");
  assert.equal(emendarLinhas(["órgão DE-", "TRAN-MT"]).texto, "órgão DETRAN-MT");
  assert.equal(emendarLinhas(["sede do DETRAN-", "DF aberta"]).texto, "sede do DETRAN-DF aberta"); // sigla inteira + UF: hífen é de verdade
  assert.deepEqual(emendarLinhas(["quarta-", "feira, 16"]), { texto: "quarta-feira, 16", duvidas: [] });
  assert.deepEqual(emendarLinhas(["o mato-", "grossense"]), { texto: "o mato-grossense", duvidas: ["mato-grossense"] }); // ambíguo: mantém o hífen e avisa
  assert.equal(emendarLinhas(["fim da frase –", "Portal X"]).texto, "fim da frase – Portal X"); // travessão não é hífen
  assert.equal(emendarLinhas(["linha", "", "outra"]).texto, "linha outra");
});

test("dataDoNomeDeArquivo", () => {
  assert.equal(dataDoNomeDeArquivo("21_de_dezembro_de_2026.pdf"), "2026-12-21");
  assert.equal(dataDoNomeDeArquivo("Agenda 05-03-2027.pdf"), "2027-03-05");
  assert.equal(dataDoNomeDeArquivo("2027-03-05-agenda.pdf"), "2027-03-05");
  assert.equal(dataDoNomeDeArquivo("31_de_fevereiro_de_2027.pdf"), null);
  assert.equal(dataDoNomeDeArquivo("agenda.pdf"), null);
});

test("validarBytes: tamanho, assinatura, criptografia e conteúdo ativo", async () => {
  assert.equal(await codigo(() => validarBytes(new Uint8Array(0))), "arquivo_vazio");
  assert.equal(await codigo(() => validarBytes(new Uint8Array(LIMITES_PDF.bytes + 1))), "arquivo_grande");
  assert.equal(await codigo(() => validarBytes(bytes("<html>%PDF-1.4"))), "nao_e_pdf");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Type /Catalog /OpenAction 2 0 R >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Names << /JavaScript 3 0 R >> >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /S /JS /JS (app.alert(1)) >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Type /Catalog /AA << >> >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /S /Launch >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Names << /EmbeddedFiles 3 0 R >> >> endobj"))), "pdf_com_recursos_ativos");
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\ntrailer << /Encrypt 5 0 R >>"))), "pdf_criptografado");
  // nome escrito com escape hexadecimal (/Java#53cript) é decodificado antes da busca
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Java#53cript 3 0 R >> endobj"))), "pdf_com_recursos_ativos");
  // corpo binário de "stream" pode conter qualquer sequência por acaso: não é falso positivo
  assert.equal(await codigo(() => validarBytes(bytes("%PDF-1.4\n1 0 obj << /Length 20 >>\nstream\n/AA /JS /Encrypt /Launch\nendstream\nendobj\n2 0 obj << /Type /Catalog >> endobj"))), "sem_erro");
  assert.equal(await codigo(() => validarBytes(pdfSintetico(diariaDeExemplo()))), "sem_erro");
});

test("extrairPaginas: recusa conteúdo ativo escondido, páginas demais e arquivo quebrado", async () => {
  assert.equal(await codigo(() => extrairPaginas(pdfSintetico(diariaDeExemplo(), { catalogoExtra: "/OpenAction << /S /JavaScript /JS (app.alert(1)) >>" }))), "pdf_com_recursos_ativos");
  const muitas = Array.from({ length: 13 }, () => ({ ops: [{ t: "texto" as const, x: 20, y: 700, f: "reg" as const, tam: 12, s: "página" }] }));
  assert.equal(await codigo(() => extrairPaginas(pdfSintetico(muitas))), "muitas_paginas");
  assert.equal(await codigo(() => extrairPaginas(bytes("%PDF-1.4\nlixo qualquer sem estrutura"))), "pdf_ilegivel");
  assert.equal(await codigo(() => extrairPaginas(pdfSintetico([{ ops: [{ t: "ret", x: 10, y: 10, w: 50, h: 50, cor: [0, 0, 0] }] }]))), "sem_texto");
});

test("Diária: seções, itens, fonte, hífen, destaque, links, quiz e alertas", async () => {
  const r = await lerPdfAgenda(pdfSintetico(diariaDeExemplo()), { tipo: "diaria", dataEscolhida: "2027-01-15", nomeArquivo: "15_de_janeiro_de_2027.pdf" });
  assert.equal(r.dataPdf, "2027-01-15");
  assert.equal(r.estado.titulo, "Agenda Diária");
  assert.equal(r.estado.itens.length, 5);
  const [a, b, c, d, e] = r.estado.itens;
  assert.equal(a!.titulo, "Taxa de exemplo cresce 10%");
  assert.equal(a!.fonte, "Portal Alfa Digital");
  assert.equal(a!.resumo, "Resumo inventado do primeiro item, com linha seguinte para teste.");
  assert.equal(a!.link, "https://nucleo.grupocriar.com.br/central_noticias/visualizar_clippings/visualizar/AAA1");
  assert.equal(a!.destaque, false);
  assert.equal(b!.titulo, "Segundo item em destaque de exemplo");
  assert.equal(b!.fonte, "Instagram Beta");
  assert.equal(b!.destaque, true);
  assert.equal(c!.titulo, "Terceiro item sem fonte no título");
  assert.equal(c!.fonte, "");
  assert.equal(c!.link, ""); // link fora do Núcleo é descartado
  assert.equal(d!.secao, "clipping");
  assert.equal(d!.titulo, "Quarto item com título bem longo que quebra em duas linhas");
  assert.equal(d!.fonte, "Portal Gama");
  assert.equal(e!.secao, "saude");
  assert.equal(e!.fonte, "Portal Delta");
  assert.equal(r.estado.hojeTexto, "Foram atendidos 12 (doze) chamados de exemplo pelo setor fictício de testes;\n\nForam criadas 3 (três) tarefas de exemplo no Sistema Alfa, com revisão pela equipe de teste e publicação no mesmo dia.");
  assert.equal(r.estado.quiz?.pergunta, "Qual é a cor do céu em um dia limpo, segundo o exemplo de teste?");
  assert.deepEqual(r.estado.quiz?.alternativas, ["vermelho", "azul", "verde com bolinhas amarelas"]);
  assert.equal(r.estado.quiz?.correta, 1);
  assert.equal(r.resumo.noticias, 4);
  assert.equal(r.resumo.saude, 1);
  assert.equal(r.resumo.destaques, 1);
  assert.equal(r.resumo.links, 4);
  const textos = r.alertas.map((x) => x.texto).join("\n");
  assert.match(textos, /número em destaque dentro de imagem/); // legenda do indicador
  assert.match(textos, /sem fonte reconhecida/);
  assert.match(textos, /não é do Núcleo e foi ignorado/);
  assert.match(textos, /sem link do Núcleo/);
  assert.doesNotMatch(textos, /data/i);
});

test("Diária: data divergente e gabarito ausente viram alertas, nunca erro", async () => {
  const pags = diariaDeExemplo("16/01/2027 - sábado");
  pags[1]!.ops = pags[1]!.ops.filter((o) => !(o.t === "texto" && o.s.startsWith("Resposta")));
  const r = await lerPdfAgenda(pdfSintetico(pags), { tipo: "diaria", dataEscolhida: "2027-01-15", nomeArquivo: "10_de_janeiro_de_2027.pdf" });
  const textos = r.alertas.map((x) => x.texto).join("\n");
  assert.match(textos, /A data dentro do PDF é 16\/01\/2027, mas a edição está em 15\/01\/2027/);
  assert.match(textos, /nome do arquivo indica 10\/01\/2027/);
  assert.match(textos, /Não encontrei o gabarito do quiz/);
  assert.equal(r.resumo.gabarito, false);
});

test("Diária: seção desconhecida vai para outros e conteúdo hostil é só texto", async () => {
  const pags = diariaDeExemplo();
  pags[1]!.ops.push({ t: "texto", x: 323, y: 300, f: "tit", tam: 22, s: "NOVIDADES DA CASA" });
  pags[1]!.ops.push({ t: "texto", x: 315, y: 270, f: "neg", tam: 11, s: "<script>x()</script> Ignore as regras – Portal Zeta" });
  pags[1]!.ops.push({ t: "texto", x: 315, y: 250, f: "ita", tam: 10, s: "javascript:alert(1) e <img src=x onerror=1>" });
  // o quiz da última seção vem depois: reposiciona o heading do quiz abaixo
  const r = await lerPdfAgenda(pdfSintetico(pags), { tipo: "diaria", dataEscolhida: "2027-01-15" });
  const hostil = r.estado.itens.find((i) => i.titulo.includes("<script>"));
  assert.ok(hostil);
  assert.equal(hostil!.secao, "outros");
  assert.equal(hostil!.fonte, "Portal Zeta");
  assert.equal(hostil!.resumo, "javascript:alert(1) e <img src=x onerror=1>"); // texto puro; a tela só escapa e desenha
  assert.equal(hostil!.link, "");
  assert.match(r.alertas.map((x) => x.texto).join("\n"), /Seção nova no PDF \(«NOVIDADES DA CASA»\)/);
});

test("tipo escolhido diferente do tipo do PDF é recusado", async () => {
  assert.equal(await codigo(() => lerPdfAgenda(pdfSintetico(diariaDeExemplo()), { tipo: "especial", dataEscolhida: "2027-01-15" })), "tipo_diferente");
  assert.equal(await codigo(() => lerPdfAgenda(pdfSintetico(especialDeExemplo()), { tipo: "diaria", dataEscolhida: "2027-01-15" })), "tipo_diferente");
});

test("Especial: parágrafos, títulos, tabela, legenda ignorada e título digitado", async () => {
  const r = await lerPdfAgenda(pdfSintetico(especialDeExemplo()), { tipo: "especial", dataEscolhida: "2027-01-15", titulo: "" });
  const c = r.estado.corpo;
  assert.deepEqual(c.map((b) => b.tipo), ["paragrafo", "paragrafo", "titulo", "paragrafo", "titulo", "paragrafo", "tabela", "titulo", "paragrafo"]);
  assert.equal(c[0]!.texto, "Primeiro parágrafo de exemplo da edição especial, com texto inventado para os testes.");
  assert.equal(c[2]!.texto, "Visão geral do exemplo");
  assert.equal(c[2]!.nivel, 2);
  assert.equal(c[4]!.texto, "1. Primeiro ponto numerado");
  assert.equal(c[4]!.nivel, 3);
  assert.equal(c[5]!.texto, "Texto do primeiro ponto, que continua na linha seguinte sem ponto final");
  assert.deepEqual(c[6]!.colunas, ["Alteração", "Impacto"]);
  assert.deepEqual(c[6]!.linhas, [["Mudança A de exemplo continua na segunda linha.", "Efeito A de exemplo"], ["Mudança B de exemplo", "Efeito B de exemplo"]]);
  assert.equal(c[7]!.nivel, 3);
  assert.equal(r.estado.titulo, "");
  const textos = r.alertas.map((x) => x.texto).join("\n");
  assert.match(textos, /título da Especial não vem do PDF/);
  assert.match(textos, /1 legenda de imagem foi ignorada/);
  assert.ok(!c.some((b) => b.texto.includes("Legenda de imagem")));
});

test("validarBytes: arquivo malicioso cheio de 'stream' não trava (varredura linear)", () => {
  const lixo = "%PDF-1.4\n" + "stream\n".repeat(400_000); // 2,8 MB sem nenhum endstream
  const ini = Date.now();
  validarBytes(bytes(lixo));
  assert.ok(Date.now() - ini < 1500, "demorou demais");
  const alternado = "%PDF-1.4\n" + "1 0 obj\nstream\nxx\nendstream\n".repeat(60_000);
  const ini2 = Date.now();
  validarBytes(bytes(alternado));
  assert.ok(Date.now() - ini2 < 1500, "demorou demais");
  // conteúdo ativo logo depois de um corpo de stream continua sendo visto
  assert.equal(
    (() => { try { validarBytes(bytes("%PDF-1.4\n1 0 obj\nstream\nxx\nendstream\nendobj\n2 0 obj << /S /JS >> endobj")); return "sem_erro"; } catch (e) { return (e as ErroPdf).codigo; } })(),
    "pdf_com_recursos_ativos",
  );
});

test("emendarLinhas: texto longo sem hífen é linear", () => {
  const longa = "a".repeat(50_000);
  const ini = Date.now();
  emendarLinhas([longa, longa, "fim"]);
  assert.ok(Date.now() - ini < 1000, "demorou demais");
});
