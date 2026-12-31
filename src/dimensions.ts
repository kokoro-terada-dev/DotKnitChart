export function parseDimension(text: string, previous: number): number {
  if (!/^\d+$/.test(text.trim())) return previous
  const value = Number(text)
  if (!Number.isFinite(value)) return previous
  return Math.max(1,Math.min(500,Math.round(value)))
}
