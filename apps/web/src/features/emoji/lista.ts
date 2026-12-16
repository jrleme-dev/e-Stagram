// Emojis mais usados, agrupados. Lista fixa e local: sem biblioteca, sem rede, sem dado do usuário.
export const GRUPOS_EMOJI: ReadonlyArray<{ nome: string; itens: readonly string[] }> = [
  { nome: "Rostos", itens: ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😛", "😜", "🤪", "🤗", "🤔", "🤨", "😐", "😶", "🙄", "😏", "😴", "😎", "🤓", "🥳", "😢", "😭", "😤", "😡", "😱", "😳", "🥺", "😬", "🤯"] },
  { nome: "Gestos", itens: ["👍", "👎", "👏", "🙌", "🙏", "💪", "👋", "🤝", "✌️", "🤞", "👌", "🤌", "👀", "🫶", "💅", "🤷", "🤦", "🙋"] },
  { nome: "Corações", itens: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💖", "💘", "✨", "⭐", "🌟", "💯", "🔥", "🎉", "🎊", "🏆"] },
  { nome: "Coisas", itens: ["☕", "🍕", "🍔", "🍰", "🍺", "🥂", "🚀", "💡", "📌", "📎", "💻", "📱", "📷", "🎧", "🎮", "🌎", "🌈", "☀️", "🌙", "🐶", "🐱", "🌱"] },
] as const;

/** Insere `emoji` na posição do cursor (ou troca a seleção). Devolve o novo texto e a nova posição do cursor. */
export function inserirNoCursor(texto: string, inicio: number, fim: number, emoji: string): { texto: string; cursor: number } {
  const a = Math.max(0, Math.min(inicio, texto.length));
  const b = Math.max(a, Math.min(fim, texto.length));
  return { texto: texto.slice(0, a) + emoji + texto.slice(b), cursor: a + emoji.length };
}
