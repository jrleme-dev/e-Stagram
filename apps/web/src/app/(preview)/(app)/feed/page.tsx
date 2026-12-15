import type { Metadata } from "next";
import { FeedPreview } from "@/features/feed/FeedPreview";

export const metadata: Metadata = { title: "Início" };

export default function FeedPage() {
  return <FeedPreview />;
}
