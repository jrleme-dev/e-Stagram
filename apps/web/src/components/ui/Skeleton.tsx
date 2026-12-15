import type { CSSProperties } from "react";
import s from "./ui.module.css";

export function Skeleton({ width = "100%", height = 16, radius }: { width?: CSSProperties["width"]; height?: number; radius?: number }) {
  return <span aria-hidden="true" className={s.skeleton} style={{ width, height, borderRadius: radius }} />;
}
