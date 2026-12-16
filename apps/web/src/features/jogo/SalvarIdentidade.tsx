"use client";

import { useEffect } from "react";
import { LADO_FOTO, RENOVAR_APOS_MS, fotoValida, lerIdentidade, montarIdentidade, precisaRenovar, salvarIdentidade } from "./identidade";

const TIPOS = new Set(["image/webp", "image/png", "image/jpeg"]);
const TENTAR_DE_NOVO_EM_MS = 10 * 60 * 1000;

// Baixa a foto de perfil da própria pessoa (a mesma rota que a tela usa) e a reduz a um quadrado pequeno.
// Devolve null sem foto (a rota devolve um GIF transparente), sem permissão de leitura ou em qualquer falha.
async function fotoReduzida(usuario: string): Promise<string | null> {
  const resposta = await fetch(`/avatar/${encodeURIComponent(usuario)}`, { credentials: "same-origin" });
  if (!resposta.ok) return null;
  const blob = await resposta.blob();
  if (!TIPOS.has(blob.type) || blob.size > 5 * 1024 * 1024) return null;
  const imagem = await createImageBitmap(blob);
  try {
    const lado = Math.min(imagem.width, imagem.height);
    if (lado < 1) return null;
    const tela = document.createElement("canvas");
    tela.width = LADO_FOTO;
    tela.height = LADO_FOTO;
    const ctx = tela.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
    const url = tela.toDataURL("image/webp", 0.8);
    return fotoValida(url) ? url : null;
  } finally {
    imagem.close();
  }
}

// Montado na área logada: mantém neste aparelho a identidade (ícone, @usuário e nome) que o jogo da tela de manutenção usa.
// Não manda nada para servidor nenhum; a cópia é apagada ao abrir /entrar (ver LimparOffline).
export function SalvarIdentidade({ usuario, nome }: { usuario: string; nome: string }) {
  useEffect(() => {
    if (!precisaRenovar(lerIdentidade(), usuario, Date.now())) return;
    let cancelado = false;
    fotoReduzida(usuario)
      .catch(() => null)
      .then((foto) => {
        if (cancelado) return;
        // Sem foto (falha ou pessoa sem ícone): tenta de novo em 10 min, não só depois do prazo normal.
        const quando = foto ? Date.now() : Date.now() - RENOVAR_APOS_MS + TENTAR_DE_NOVO_EM_MS;
        salvarIdentidade(montarIdentidade(usuario, nome, foto, quando));
      });
    return () => {
      cancelado = true;
    };
  }, [usuario, nome]);
  return null;
}
