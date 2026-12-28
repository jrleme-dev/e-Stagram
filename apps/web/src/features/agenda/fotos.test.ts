import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { caixaFoto, legendaIndicador, ordenarFotos } from "./pdf/fotos.ts";
import { normalizarFoto } from "./pdf/normalizarFoto.ts";
import { dadosDeEstado, edicaoDePrevia, estadoDeEdicao, pendencias } from "./rascunho.ts";
import { parseEdicao } from "./tipos.ts";

const id = "6fc10df4-9530-4c54-83d9-d7ba50d999fe";
const exemplo = {
  id, tipo: "diaria", estado: "rascunho", titulo: "Agenda Diária", data: "2026-12-23",
  blocos: [{ secao: "hoje", tipo: "paragrafo", conteudo: { texto: "Encontro da equipe" } }],
  fotos: [{ id, incluir: false, vertical: true, legenda: "" }],
};

test("primeira página: ignora duas marcas e a arte e conserva as sete fotos em ordem de coluna", () => {
  const caixas = [[93,0,93,78],[14,0,78,78],[181,0,415,239],[15,431,273,242],[16,713,270,115],
    [309,258,272,115],[309,374,272,111],[309,484,272,112],[309,595,272,112],[309,706,271,106]];
  const fotos = caixas.flatMap(([x,topo,w,h]) => {
    const f = caixaFoto([w,0,0,h,x,842-topo-h],1,595,842);
    return f ? [f] : [];
  });
  assert.deepEqual(ordenarFotos(fotos.reverse(),595).map(f=>f.topo), [431,713,258,374,484,595,706]);
  assert.equal(caixaFoto([30,0,0,30,3,3],2,595,842), null);
  assert.equal(caixaFoto([100,0,0,100,NaN,3],2,595,842), null);
});

test("legendas de fotos não são indicadores", () => {
  assert.equal(legendaIndicador("Ceia de Natal"),false);
  assert.equal(legendaIndicador("Colaborador teste"),false);
  assert.equal(legendaIndicador("Número de chamados atendidos"),true);
});

test("o editor confirma a imagem e a legenda antes da prévia", () => {
  const e = estadoDeEdicao(parseEdicao(exemplo)!);
  assert.equal(edicaoDePrevia(e,"diaria",id).fotos?.length,0);
  e.fotos![0]!.incluir = true;
  assert(pendencias(e,"diaria").some(p=>p.campo==="fotos" && p.bloqueia));
  e.fotos![0]!.legenda = "Confraternização";
  assert(!pendencias(e,"diaria").some(p=>p.bloqueia));
  assert.equal(edicaoDePrevia(e,"diaria",id).fotos?.length,1);
  assert.deepEqual(dadosDeEstado(e,"diaria").fotos,[{id, incluir:true, legenda:"Confraternização"}]);
  assert.equal(dadosDeEstado(e,"especial").fotos,undefined);
});

test("descarta metadados inválidos e mantém compatibilidade com edições sem fotos", () => {
  assert.deepEqual(parseEdicao({...exemplo, fotos:undefined})?.fotos,[]);
  assert.deepEqual(parseEdicao({...exemplo, fotos:[{...exemplo.fotos[0],id:"../../"}]})?.fotos,[]);
});

test("RGB e RGBA geram WebP limitado sem EXIF; rejeita pixels inválidos", async () => {
  for (const channels of [3,4]) {
    const f = await normalizarFoto({width:240,height:100,data:new Uint8ClampedArray(240*100*channels).fill(160)});
    assert(f);
    const b = Buffer.from(f.webp,"base64");
    assert(b.byteLength<=262144);
    const meta = await sharp(b).metadata();
    assert.equal(meta.format,"webp");
    assert.equal(meta.width,240);
    assert.equal(meta.exif,undefined);
  }
  assert.equal(await normalizarFoto({width:240,height:100,data:new Uint8Array(1)}),null);
  assert.equal(await normalizarFoto({width:4000,height:4000,data:new Uint8Array(1)}),null);
});
