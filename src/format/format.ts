export function formatBRL(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR")}`;
}

export function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const twoDigits = (part: number) => String(part).padStart(2, "0");
  return `${twoDigits(Math.floor(seconds / 60))}:${twoDigits(seconds % 60)}`;
}
