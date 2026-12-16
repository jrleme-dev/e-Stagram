/* eslint-disable @next/next/no-img-element -- URL assinada do Storage; next/image não otimiza WebP animado. */
import s from "./figurinhas.module.css";

export function FigurinhaImg({ url, alt, className, tamanho }: { url: string; alt: string; className?: string; tamanho?: number }) {
  return <img src={url} alt={alt} loading="lazy" className={className ?? s.figurinha} width={tamanho} height={tamanho} />;
}
