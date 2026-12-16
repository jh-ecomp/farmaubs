import type { CicloAtivoResponseDto, CicloHistoricoItemDto } from "@farmaubs/shared";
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

function responsavel(valor: unknown): { id: string; nome: string } | null {
  if (!valor || typeof valor !== "object") return null;
  const id = texto((valor as { id?: unknown }).id);
  const nome = texto((valor as { nome?: unknown }).nome);
  if (!id || !nome) return null;
  return { id, nome };
}

function cicloDe(bruto: Record<string, unknown>): CicloAtivoResponseDto | null {
  const id = texto(bruto.id);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const iniciadoEm = texto(bruto.iniciadoEm);
  const abertoPor = responsavel(bruto.abertoPor);
  const totalItens = inteiro(bruto.totalItens);
  const itensConferidos = inteiro(bruto.itensConferidos);
  const totalDivergencias = inteiro(bruto.totalDivergencias);
  if (!id || !numeroCiclo || !iniciadoEm || !abertoPor || totalItens === null || itensConferidos === null || totalDivergencias === null) {
    return null;
  }
  return {
    id,
    ubsId: texto(bruto.ubsId),
    numeroCiclo,
    status: "EM_ANDAMENTO",
    iniciadoEm,
    observacoesAbertura: typeof bruto.observacoesAbertura === "string" ? bruto.observacoesAbertura : null,
    abertoPor,
    totalItens,
    itensConferidos,
    percentualConcluido: calcularProgressoInventario(totalItens, itensConferidos),
    totalDivergencias,
  };
}

/** `null` é ciclo fechado. `undefined` é corpo que não dá para ler. */
export function lerCicloAtivo(corpo: unknown): CicloAtivoResponseDto | null | undefined {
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

function itemHistorico(bruto: Record<string, unknown>): CicloHistoricoItemDto | null {
  if (texto(bruto.status) !== "HOMOLOGADO") return null;
  const id = texto(bruto.id);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const iniciadoEm = texto(bruto.iniciadoEm);
  const homologadoEm = texto(bruto.homologadoEm);
  const abertoPor = responsavel(bruto.abertoPor);
  const homologadoPor = responsavel(bruto.homologadoPor);
  const totalItens = inteiro(bruto.totalItens);
  const itensConferidos = inteiro(bruto.itensConferidos);
  const totalDivergencias = inteiro(bruto.totalDivergencias);
  if (!id || !numeroCiclo || !iniciadoEm || !homologadoEm || !abertoPor || !homologadoPor || totalItens === null || itensConferidos === null || totalDivergencias === null) {
    return null;
  }
  return {
    id,
    ubsId: texto(bruto.ubsId),
    numeroCiclo,
    status: "HOMOLOGADO",
    iniciadoEm,
    homologadoEm,
    observacoesAbertura: typeof bruto.observacoesAbertura === "string" ? bruto.observacoesAbertura : null,
    motivoCancelamento: typeof bruto.motivoCancelamento === "string" ? bruto.motivoCancelamento : null,
    abertoPor,
    homologadoPor,
    totalItens,
    itensConferidos,
    percentualConcluido: calcularProgressoInventario(totalItens, itensConferidos),
    totalDivergencias,
  };
}

export type AtaResumo = {
  numeroAta: string;
  numeroCiclo: string;
  dataEmissao: string;
  farmaceuticoNome: string;
  totalSobras: number;
  totalFaltas: number;
};

/** A ata oficial traz número, sobras e faltas. O histórico do ciclo não traz. */
export function lerAta(corpo: unknown): AtaResumo | null {
  if (!corpo || typeof corpo !== "object") return null;
  const bruto = corpo as Record<string, unknown>;
  const resumo = bruto.resumo;
  const farma = bruto.farmaceuticoResponsavel;
  if (!resumo || typeof resumo !== "object" || !farma || typeof farma !== "object") return null;
  const numeroAta = texto(bruto.numeroAta);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const dataEmissao = texto(bruto.dataEmissao);
  const farmaceuticoNome = texto((farma as { nome?: unknown }).nome);
  const totalSobras = inteiro((resumo as { totalUnidadesSobra?: unknown }).totalUnidadesSobra);
  const totalFaltas = inteiro((resumo as { totalUnidadesFalta?: unknown }).totalUnidadesFalta);
  if (!numeroAta || !numeroCiclo || !dataEmissao || !farmaceuticoNome || totalSobras === null || totalFaltas === null) return null;
  return { numeroAta, numeroCiclo, dataEmissao, farmaceuticoNome, totalSobras, totalFaltas };
}

/** Rota que o Nest ainda não tem responde "Cannot GET /...". Isso não vai para a tela. */
export function textoErroHttp(status: number, message: string, padrao: string): string {
  if (status === 404 && message.startsWith("Cannot ")) return padrao;
  return message || padrao;
}

/** Os três últimos homologados. `null` quando a lista não veio no formato da API. */
export function lerHistoricoInventario(corpo: unknown): CicloHistoricoItemDto[] | null {
  const lista = Array.isArray(corpo)
    ? corpo
    : corpo && typeof corpo === "object" && Array.isArray((corpo as { items?: unknown }).items)
      ? (corpo as { items: unknown[] }).items
      : null;
  if (!lista) return null;
  const homologados: CicloHistoricoItemDto[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const lido = itemHistorico(item as Record<string, unknown>);
    if (lido) homologados.push(lido);
    if (homologados.length === 3) break;
  }
  return homologados;
}
