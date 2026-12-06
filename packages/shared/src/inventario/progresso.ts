/** Percentual inteiro das contagens. Total zero conta como 0, para a barra não passar de 100. */
export function calcularProgressoInventario(totalItens: number, itensContados: number): number {
  if (!Number.isFinite(totalItens) || totalItens <= 0) return 0;
  if (!Number.isFinite(itensContados) || itensContados <= 0) return 0;
  const contados = Math.min(itensContados, totalItens);
  return Math.round((contados / totalItens) * 100);
}
