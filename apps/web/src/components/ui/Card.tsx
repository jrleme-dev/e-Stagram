import type { HTMLAttributes } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx(s.card, className)} data-ui="cartao" {...rest} />;
}
