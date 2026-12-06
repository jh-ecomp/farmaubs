import type { InventarioCicloAtivoDTO, InventarioHistoricoItemDTO } from "@farmaubs/shared";
import { calcularProgressoInventario } from "@farmaubs/shared";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "INV-2026/10" vira "outubro de 2026". Sem esse padrão, o mês fica em branco. */
export function mesReferencia(numeroCiclo: string): string {
  const match = /(\d{4})\/(\d{1,2})/.exec(numeroCiclo);
  if (!match) return "";
  const mes = Number(match[2]);
  const nome = MESES[mes - 1];
  if (!nome) return "";
  return `${nome} de ${match[1]}`;
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function inteiro(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? Math.trunc(valor) : null;
}

function cicloDe(bruto: Record<string, unknown>): InventarioCicloAtivoDTO | null {
  const id = texto(bruto.id);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const iniciadoEm = texto(bruto.iniciadoEm);
  const abertoPor = bruto.abertoPor;
  const abertoPorNome =
    texto(bruto.abertoPorNome) ||
    (abertoPor && typeof abertoPor === "object" ? texto((abertoPor as { nome?: unknown }).nome) : "");
  const totalItens = inteiro(bruto.totalItens);
  const itensConferidos = inteiro(bruto.itensConferidos);
  const totalDivergencias = inteiro(bruto.totalDivergencias);
  if (!id || !numeroCiclo || !iniciadoEm || !abertoPorNome || totalItens === null || itensConferidos === null || totalDivergencias === null) {
    return null;
  }
  return {
    id,
    numeroCiclo,
    status: "EM_ANDAMENTO",
    iniciadoEm,
    abertoPorNome,
    totalItens,
    itensConferidos,
    percentualConcluido: calcularProgressoInventario(totalItens, itensConferidos),
    totalDivergencias,
  };
}

/** `null` é ciclo fechado. `undefined` é corpo que não dá para ler. */
export function lerCicloAtivo(corpo: unknown): InventarioCicloAtivoDTO | null | undefined {
  if (corpo === null) return null;
  if (!corpo || typeof corpo !== "object") return undefined;
  const bruto = corpo as Record<string, unknown>;
  if ("cicloAtivo" in bruto) {
    if (bruto.cicloAtivo === null) return null;
    if (!bruto.cicloAtivo || typeof bruto.cicloAtivo !== "object") return undefined;
    return cicloDe(bruto.cicloAtivo as Record<string, unknown>) ?? undefined;
  }
  return cicloDe(bruto) ?? undefined;
}

function itemHistorico(bruto: Record<string, unknown>): InventarioHistoricoItemDTO | null {
  const status = texto(bruto.status);
  if (status && status !== "HOMOLOGADO") return null;
  const id = texto(bruto.id);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const numeroAta = texto(bruto.numeroAta);
  const homologadoEm = texto(bruto.homologadoEm);
  const farmaceuticoNome = texto(bruto.farmaceuticoNome);
  const totalSobras = inteiro(bruto.totalSobras);
  const totalFaltas = inteiro(bruto.totalFaltas);
  if (!id || !numeroCiclo || !numeroAta || !homologadoEm || !farmaceuticoNome || totalSobras === null || totalFaltas === null) {
    return null;
  }
  return { id, numeroCiclo, numeroAta, homologadoEm, farmaceuticoNome, totalSobras, totalFaltas };
}

/** Rota que o Nest ainda não tem responde "Cannot GET /...". Isso não vai para a tela. */
export function textoErroHttp(status: number, message: string, padrao: string): string {
  if (status === 404 && message.startsWith("Cannot ")) return padrao;
  return message || padrao;
}

/** Os três últimos homologados. `null` quando a lista não veio no formato da API. */
export function lerHistoricoInventario(corpo: unknown): InventarioHistoricoItemDTO[] | null {
  const lista = Array.isArray(corpo)
    ? corpo
    : corpo && typeof corpo === "object" && Array.isArray((corpo as { itens?: unknown }).itens)
      ? (corpo as { itens: unknown[] }).itens
      : corpo && typeof corpo === "object" && Array.isArray((corpo as { ciclos?: unknown }).ciclos)
        ? (corpo as { ciclos: unknown[] }).ciclos
        : null;
  if (!lista) return null;
  const homologados: InventarioHistoricoItemDTO[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const lido = itemHistorico(item as Record<string, unknown>);
    if (lido) homologados.push(lido);
    if (homologados.length === 3) break;
  }
  return homologados;
}
