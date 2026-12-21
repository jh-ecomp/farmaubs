import { calcularDivergencia } from "@farmaubs/shared";
import type { ItemContagemResumo } from "./inventario-visao";

export const DEBOUNCE_BUSCA_CONTAGEM_MS = 300;
export const DEBOUNCE_AUTOSAVE_CONTAGEM_MS = 1000;

export const TEXTO_SALVANDO_CONTAGEM = "Salvando contagem...";
export const TEXTO_CONTAGEM_SALVA = "Todas as contagens salvas";

export type FiltroContagemFisica = "PENDENTES" | "CONTADOS" | "TODOS";

export function textoRetencaoContagem(quantidade: number): string {
  const caixas = quantidade === 1 ? "1 contagem retida" : `${quantidade} contagens retidas`;
  return `${caixas} neste aparelho até a rede voltar`;
}

/** Contagem cega: o primeiro "+" sai de zero, não do saldo teórico. Nunca passa de zero para baixo. */
export function ajustarQuantidade(atual: number | null, delta: number): number {
  const proxima = (atual ?? 0) + delta;
  return proxima < 0 ? 0 : Math.trunc(proxima);
}

export function quantidadeEfetiva(
  item: Pick<ItemContagemResumo, "id" | "quantidadeFisica">,
  locais: Readonly<Record<string, number>>,
): number | null {
  if (Object.prototype.hasOwnProperty.call(locais, item.id)) return locais[item.id];
  return item.quantidadeFisica;
}

export function filtrarContagem(
  itens: readonly ItemContagemResumo[],
  filtro: FiltroContagemFisica,
  termo: string,
  locais: Readonly<Record<string, number>>,
): ItemContagemResumo[] {
  const busca = termo.trim().toLowerCase();
  return itens.filter((item) => {
    const contado = quantidadeEfetiva(item, locais) !== null;
    if (filtro === "PENDENTES" && contado) return false;
    if (filtro === "CONTADOS" && !contado) return false;
    if (!busca) return true;
    const alvo = [item.medicamento, item.principioAtivo, item.apresentacao ?? "", item.numeroLote].join(" ").toLowerCase();
    return alvo.includes(busca);
  });
}

export function textoDivergencia(teorico: number, fisico: number): string {
  const divergencia = calcularDivergencia(teorico, fisico);
  if (divergencia === 0) return "Conforme";
  if (divergencia > 0) return `+${divergencia} Sobra`;
  return `${divergencia} Falta`;
}

export function fundirContagens(atuais: readonly ItemContagemResumo[], salvos: readonly ItemContagemResumo[]): ItemContagemResumo[] {
  if (salvos.length === 0) return [...atuais];
  const porId = new Map(salvos.map((item) => [item.id, item]));
  return atuais.map((item) => porId.get(item.id) ?? item);
}
