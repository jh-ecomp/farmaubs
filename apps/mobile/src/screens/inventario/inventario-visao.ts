import {
  calcularProgressoInventario,
  MOTIVOS_DIVERGENCIA_INVENTARIO,
  type CicloAtivoResponseDto,
  type CicloHistoricoItemDto,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";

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

function motivoDe(valor: unknown): MotivoDivergenciaInventario | null {
  return typeof valor === "string" && (MOTIVOS_DIVERGENCIA_INVENTARIO as readonly string[]).includes(valor)
    ? (valor as MotivoDivergenciaInventario)
    : null;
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
  hashIntegridade: string;
  ubsNome: string;
  farmaceuticoNome: string;
  farmaceuticoCrf: string;
  totalItens: number;
  totalConformes: number;
  totalDivergencias: number;
  totalSobras: number;
  totalFaltas: number;
  saldoFisicoGlobal: number;
};

export type HomologacaoEmitida = {
  numeroAta: string;
  hashIntegridade: string;
  totalItens: number;
  totalDivergencias: number;
  totalSobras: number;
  totalFaltas: number;
};

export type ItemContagemResumo = {
  id: string;
  medicamento: string;
  principioAtivo: string;
  apresentacao: string | null;
  numeroLote: string;
  dataValidade: string;
  quantidadeTeorica: number;
  quantidadeFisica: number | null;
  divergencia: number | null;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
};

/** O mapa com filtro TODOS é a lista de caixas do ciclo. */
export function lerItensContagem(corpo: unknown): ItemContagemResumo[] | null {
  if (!corpo || typeof corpo !== "object") return null;
  const lista = (corpo as { items?: unknown }).items;
  if (!Array.isArray(lista)) return null;
  const itens: ItemContagemResumo[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const bruto = item as Record<string, unknown>;
    const id = texto(bruto.id);
    const medicamento = texto(bruto.medicamento);
    const numeroLote = texto(bruto.numeroLote);
    const dataValidade = texto(bruto.dataValidade);
    const quantidadeTeorica = inteiro(bruto.quantidadeTeorica);
    if (!id || !medicamento || !numeroLote || !dataValidade || quantidadeTeorica === null) continue;
    const fisica = bruto.quantidadeFisica;
    const apresentacao = texto(bruto.apresentacao);
    const justificativa = texto(bruto.justificativaDivergencia);
    itens.push({
      id,
      medicamento,
      principioAtivo: texto(bruto.principioAtivo),
      apresentacao: apresentacao || null,
      numeroLote,
      dataValidade,
      quantidadeTeorica,
      quantidadeFisica: fisica === null || fisica === undefined ? null : inteiro(fisica),
      divergencia: inteiro(bruto.divergencia),
      motivoDivergencia: motivoDe(bruto.motivoDivergencia),
      justificativaDivergencia: justificativa || null,
    });
  }
  return itens;
}

export const ITENS_POR_PAGINA_CONTAGEM = 10;

/** A API manda o ciclo inteiro. A tela corta de 10 em 10. */
export function fatiaContagem<T>(itens: readonly T[], pagina: number): T[] {
  const inicio = Math.max(0, Math.floor(pagina)) * ITENS_POR_PAGINA_CONTAGEM;
  return itens.slice(inicio, inicio + ITENS_POR_PAGINA_CONTAGEM);
}

/** A ata oficial traz número, sobras e faltas. O histórico do ciclo não traz. */
export function lerAta(corpo: unknown): AtaResumo | null {
  if (!corpo || typeof corpo !== "object") return null;
  const bruto = corpo as Record<string, unknown>;
  const resumo = bruto.resumo;
  const farma = bruto.farmaceuticoResponsavel;
  if (!resumo || typeof resumo !== "object" || !farma || typeof farma !== "object") return null;
  const quadro = resumo as Record<string, unknown>;
  const numeroAta = texto(bruto.numeroAta);
  const numeroCiclo = texto(bruto.numeroCiclo);
  const dataEmissao = texto(bruto.dataEmissao);
  const farmaceuticoNome = texto((farma as { nome?: unknown }).nome);
  const totalSobras = inteiro(quadro.totalUnidadesSobra);
  const totalFaltas = inteiro(quadro.totalUnidadesFalta);
  if (!numeroAta || !numeroCiclo || !dataEmissao || !farmaceuticoNome || totalSobras === null || totalFaltas === null) return null;
  const ubs = bruto.ubs;
  return {
    numeroAta,
    numeroCiclo,
    dataEmissao,
    hashIntegridade: texto(bruto.hashIntegridade),
    ubsNome: ubs && typeof ubs === "object" ? texto((ubs as { nome?: unknown }).nome) : "",
    farmaceuticoNome,
    farmaceuticoCrf: texto((farma as { crf?: unknown }).crf),
    totalItens: inteiro(quadro.totalItens) ?? 0,
    totalConformes: inteiro(quadro.totalConformes) ?? 0,
    totalDivergencias: inteiro(quadro.totalDivergentes) ?? 0,
    totalSobras,
    totalFaltas,
    saldoFisicoGlobal: inteiro(quadro.saldoFisicoTotal) ?? 0,
  };
}

/** O POST de homologação devolve a ata sem o farmacêutico. O GET completa o restante. */
export function lerHomologacao(corpo: unknown): HomologacaoEmitida | null {
  if (!corpo || typeof corpo !== "object") return null;
  const ata = (corpo as { ata?: unknown }).ata;
  if (!ata || typeof ata !== "object") return null;
  const bruto = ata as Record<string, unknown>;
  const numeroAta = texto(bruto.numeroAta);
  const hashIntegridade = texto(bruto.hashIntegridade);
  const totalItens = inteiro(bruto.totalItensConferidos);
  const totalDivergencias = inteiro(bruto.totalItensComDivergencia);
  const totalSobras = inteiro(bruto.totalUnidadesSobra);
  const totalFaltas = inteiro(bruto.totalUnidadesFalta);
  if (!numeroAta || !hashIntegridade || totalItens === null || totalDivergencias === null || totalSobras === null || totalFaltas === null) return null;
  return { numeroAta, hashIntegridade, totalItens, totalDivergencias, totalSobras, totalFaltas };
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
