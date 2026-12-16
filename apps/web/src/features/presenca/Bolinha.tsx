"use client";

import { usePresenca } from "./ProvedorPresenca";
import s from "./presenca.module.css";

// Verde cheia = online; cinza vazada (só o contorno) = offline. A forma também muda, não só a cor.
export function Bolinha({ perfilId }: { perfilId: string }) {
  const online = usePresenca(perfilId);
  if (online === undefined) return null;
  return <span className={s.bolinha} data-online={online || undefined} title={online ? "Online" : "Offline"} role="img" aria-label={online ? "online" : "offline"} />;
}
