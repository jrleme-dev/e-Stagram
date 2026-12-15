import { Card, EmptyState } from "@/components/ui";

export function EmBreve({ titulo, fatia }: { titulo: string; fatia: number }) {
  return (
    <Card>
      <EmptyState titulo={titulo} texto={`Esta área chega na fatia ${fatia}. Por enquanto é só o shell de navegação.`} />
    </Card>
  );
}
