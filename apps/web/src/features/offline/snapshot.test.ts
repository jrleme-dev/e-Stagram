import { test } from "node:test";
import assert from "node:assert/strict";
import { lerSnapshot, montarSnapshot, MAX_POSTS, VALIDADE_MS } from "./snapshot.ts";
import type { PostView } from "../feed/tipos.ts";

const AGORA = Date.UTC(2026, 11, 15, 12, 0, 0);
const post = (n: number, extra: Partial<PostView> = {}): PostView => ({
  id: `id-${n}`,
  autor: { id: "u1", nome: "Ana", usuario: "ana", cargo: "Dev" },
  texto: `texto ${n}`,
  quando: "há 5 min",
  quandoAbsoluto: "15 de dezembro de 2026 09:00",
  midias: [{ url: "https://x.invalid/assinada?token=segredo", alt: "foto" }],
  curtidas: 2,
  comentarios: 1,
  meu: true,
  podeEditar: true,
  ...extra,
});

test("monta só o necessário: sem URLs de imagem, sem flags de edição, no máximo 20 posts", () => {
  const snap = montarSnapshot("u1", "geral", Array.from({ length: 30 }, (_, i) => post(i)), AGORA);
  assert.equal(snap.posts.length, MAX_POSTS);
  const json = JSON.stringify(snap);
  assert.ok(!json.includes("segredo") && !json.includes("x.invalid"), "URL assinada não pode ir para o aparelho");
  assert.ok(!json.includes("podeEditar") && !json.includes("meu"));
  assert.equal(snap.posts[0]?.imagens, 1);
});

test("ida e volta preserva o conteúdo", () => {
  const snap = montarSnapshot("u1", "seguindo", [post(1)], AGORA);
  const lido = lerSnapshot(JSON.stringify(snap), AGORA + 1000);
  assert.deepEqual(lido, snap);
});

test("vence em 24 horas e recusa data no futuro", () => {
  const bruto = JSON.stringify(montarSnapshot("u1", "geral", [post(1)], AGORA));
  assert.ok(lerSnapshot(bruto, AGORA + VALIDADE_MS));
  assert.equal(lerSnapshot(bruto, AGORA + VALIDADE_MS + 1), null);
  assert.equal(lerSnapshot(bruto, AGORA - 10 * 60_000), null);
});

test("recusa lixo, versão errada, formato quebrado e excesso de posts", () => {
  const base = montarSnapshot("u1", "geral", [post(1)], AGORA);
  const ruins: unknown[] = [
    null, "x", 5, [], { ...base, v: 2 }, { ...base, uid: 7 }, { ...base, aba: "outra" }, { ...base, salvoEm: "ontem" },
    { ...base, posts: "nada" }, { ...base, posts: [{ id: 1 }] },
    { ...base, posts: Array.from({ length: MAX_POSTS + 1 }, () => base.posts[0]) },
    { ...base, posts: [{ ...base.posts[0], imagens: -1 }] },
    { ...base, posts: [{ ...base.posts[0], texto: "x".repeat(4001) }] },
  ];
  for (const r of ruins) assert.equal(lerSnapshot(JSON.stringify(r), AGORA), null, JSON.stringify(r)?.slice(0, 60));
  assert.equal(lerSnapshot("{quebrado", AGORA), null);
  assert.equal(lerSnapshot(null, AGORA), null);
  assert.equal(lerSnapshot("", AGORA), null);
  assert.equal(lerSnapshot("x".repeat(500_001), AGORA), null);
});
