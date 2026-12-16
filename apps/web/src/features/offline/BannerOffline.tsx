"use client";

import { IconWifiOff } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import s from "./offline.module.css";

// Aviso global quando cai a conexão. Escrita (publicar, curtir, seguir, comentar) fica desligada nos botões.
export function BannerOffline() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className={s.banner} role="status">
      <IconWifiOff size={20} />
      <p>Você está offline. Dá para ler o que já abriu; publicar, comentar, curtir e seguir voltam quando a conexão voltar.</p>
    </div>
  );
}
