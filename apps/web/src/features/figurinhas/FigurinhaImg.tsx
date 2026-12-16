"use client";

/* eslint-disable @next/next/no-img-element -- URL assinada do Storage; next/image não otimiza WebP animado. */
import s from "./figurinhas.module.css";
import { tocarSom } from "./som";

type Props = { url: string; alt: string; className?: string; tamanho?: number; somUrl?: string };

// Com som, a figurinha vira um botão: o som só toca quando a pessoa toca (nunca sozinho).
export function FigurinhaImg({ url, alt, className, tamanho, somUrl }: Props) {
  const img = <img src={url} alt={somUrl ? "" : alt} loading="lazy" className={className ?? s.figurinha} width={tamanho} height={tamanho} />;
  if (!somUrl) return img;
  return (
    <button type="button" className={s.comSom} onClick={(e) => { e.stopPropagation(); tocarSom(somUrl); }} aria-label={`${alt} com som: tocar`}>
      {img}
      <span className={s.selo} aria-hidden="true">🔊</span>
    </button>
  );
}
