import {
  SEVERIDADES_ALERTA_ESTOQUE,
  STATUS_ALERTA_ESTOQUE,
  TIPOS_ALERTA_ESTOQUE,
  type AlertaEstoqueItemDto,
  type ResumoAlertasUbsDto,
  type SeveridadeAlertaEstoque,
  type StatusAlertaEstoque,
  type TipoAlertaEstoque,
} from "@farmaubs/shared";

export const TEXTO_ATALHO_ALERTAS = "Alertas de Estoque";
export const TEXTO_MARCAR_LIDO = "Marcar como lido";
export const TEXTO_MARCAR_TODOS = "Marcar todos como lidos";
export const LIMITE_ALERTAS = 50;

export type AbaCentral = "VENCIMENTO" | "RUPTURA";
export type TomSelo = "critico" | "atencao";

type CacheUbs = {
  resumo: ResumoAlertasUbsDto | null;
  listas: Partial<Record<AbaCentral, AlertaEstoqueItemDto[]>>;
};

/** shortcut: cache só enquanto o app está aberto; gravar em disco se a lista precisar sobreviver ao fechar o Expo. */
const cache = new Map<string, CacheUbs>();

export function caminhoAlertas(aba: AbaCentral, pagina: number): string {
  return `/api/v1/alertas?aba=${aba}&pagina=${pagina}&limite=${LIMITE_ALERTAS}`;
}

export function tomDoSelo(resumo: Pick<ResumoAlertasUbsDto, "totalNaoLidos" | "totalCriticos"> | null): TomSelo | null {
  if (!resumo || resumo.totalNaoLidos <= 0) return null;
  return resumo.totalCriticos > 0 ? "critico" : "atencao";
}

export function textoValidade(dataIso: string | null): string {
  if (!dataIso) return "—";
  const base = dataIso.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base);
  if (!match) return dataIso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function textoPrazoVencimento(alerta: Pick<AlertaEstoqueItemDto, "tipoAlerta" | "diasParaVencer">): string {
  const dias = alerta.diasParaVencer ?? 0;
  if (alerta.tipoAlerta === "VENCIDO") {
    const abs = Math.abs(dias);
    return `Vencido há ${abs} ${abs === 1 ? "dia" : "dias"}`;
  }
  if (dias === 0) return "Vence hoje";
  return `Vence em ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export function textoCobertura(alerta: Pick<AlertaEstoqueItemDto, "tipoAlerta" | "coberturaDias">): string {
  if (alerta.tipoAlerta === "ESTOQUE_ZERADO") return "0 dias (Zerado)";
  if (alerta.coberturaDias === null) return "—";
  return `${alerta.coberturaDias} ${alerta.coberturaDias === 1 ? "dia" : "dias"}`;
}

/** [AL-05]: Uma linha do card do sino, no mesmo formato da gaveta web. */
export function textoResumoSino(alerta: Pick<AlertaEstoqueItemDto, "tipoAlerta" | "numeroLote" | "diasParaVencer" | "saldoAtual" | "coberturaDias">): string {
  if (alerta.tipoAlerta === "VENCIDO") {
    const dias = Math.abs(alerta.diasParaVencer ?? 0);
    return `Lote ${alerta.numeroLote ?? "—"} vencido há ${dias} ${dias === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
  }
  if (alerta.tipoAlerta === "VENCIMENTO_PROXIMO") {
    const dias = alerta.diasParaVencer ?? 0;
    return `Lote ${alerta.numeroLote ?? "—"} vence em ${dias} ${dias === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
  }
  if (alerta.tipoAlerta === "ESTOQUE_ZERADO") return "Estoque zerado na UBS (0 unid. disponíveis)";
  const cobertura = alerta.coberturaDias ?? 0;
  return `Cobertura para ${cobertura} ${cobertura === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
}

export function textoCmd(valor: number | null): string {
  if (valor === null) return "—";
  return `${valor.toFixed(2)} un./dia`;
}

export function ordenarAlertas(itens: readonly AlertaEstoqueItemDto[], aba: AbaCentral): AlertaEstoqueItemDto[] {
  return [...itens].sort((a, b) => {
    const severidade = Number(b.severidade === "CRITICO") - Number(a.severidade === "CRITICO");
    if (severidade !== 0) return severidade;
    if (aba === "VENCIMENTO") return (a.diasParaVencer ?? 9999) - (b.diasParaVencer ?? 9999);
    return (a.coberturaDias ?? 9999) - (b.coberturaDias ?? 9999);
  });
}

export function aplicarLeitura(
  itens: readonly AlertaEstoqueItemDto[],
  resumo: ResumoAlertasUbsDto,
  id: string,
): { itens: AlertaEstoqueItemDto[]; resumo: ResumoAlertasUbsDto } {
  const alvo = itens.find((item) => item.id === id);
  if (!alvo || alvo.status !== "ATIVO") return { itens: [...itens], resumo };
  return {
    itens: itens.map((item) => (item.id === id ? { ...item, status: "LIDO" } : item)),
    resumo: { ...resumo, totalNaoLidos: Math.max(0, resumo.totalNaoLidos - 1) },
  };
}

export function aplicarLeituraTodos(
  itens: readonly AlertaEstoqueItemDto[],
  resumo: ResumoAlertasUbsDto,
): { itens: AlertaEstoqueItemDto[]; resumo: ResumoAlertasUbsDto } {
  return {
    itens: itens.map((item) => (item.status === "ATIVO" ? { ...item, status: "LIDO" } : item)),
    resumo: { ...resumo, totalNaoLidos: 0 },
  };
}

export function lerCache(ubsId: string): CacheUbs | null {
  return cache.get(ubsId) ?? null;
}

export function gravarResumo(ubsId: string, resumo: ResumoAlertasUbsDto): void {
  const atual = cache.get(ubsId) ?? { resumo: null, listas: {} };
  cache.set(ubsId, { ...atual, resumo });
}

export function gravarLista(ubsId: string, aba: AbaCentral, itens: AlertaEstoqueItemDto[]): void {
  const atual = cache.get(ubsId) ?? { resumo: null, listas: {} };
  cache.set(ubsId, { ...atual, listas: { ...atual.listas, [aba]: itens } });
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function inteiro(valor: unknown): number | null {
  const lido = numero(valor);
  return lido === null ? null : Math.trunc(lido);
}

function umDe<T extends string>(valor: unknown, opcoes: readonly T[]): T | null {
  return typeof valor === "string" && (opcoes as readonly string[]).includes(valor) ? (valor as T) : null;
}

function porCategoria(valor: unknown): ResumoAlertasUbsDto["porCategoria"] | null {
  if (!valor || typeof valor !== "object") return null;
  const bruto = valor as Record<string, unknown>;
  const vencimentoCritico = inteiro(bruto.vencimentoCritico);
  const vencimentoAtencao = inteiro(bruto.vencimentoAtencao);
  const rupturaCritica = inteiro(bruto.rupturaCritica);
  const rupturaAtencao = inteiro(bruto.rupturaAtencao);
  if (vencimentoCritico === null || vencimentoAtencao === null || rupturaCritica === null || rupturaAtencao === null) return null;
  return { vencimentoCritico, vencimentoAtencao, rupturaCritica, rupturaAtencao };
}

export function lerResumo(corpo: unknown): ResumoAlertasUbsDto | null {
  if (!corpo || typeof corpo !== "object") return null;
  const bruto = corpo as Record<string, unknown>;
  const totalAtivos = inteiro(bruto.totalAtivos);
  const totalNaoLidos = inteiro(bruto.totalNaoLidos);
  const totalCriticos = inteiro(bruto.totalCriticos);
  const totalAtencao = inteiro(bruto.totalAtencao);
  const categorias = porCategoria(bruto.porCategoria);
  if (totalAtivos === null || totalNaoLidos === null || totalCriticos === null || totalAtencao === null || !categorias) return null;
  return { totalAtivos, totalNaoLidos, totalCriticos, totalAtencao, porCategoria: categorias };
}

function lerAlerta(bruto: Record<string, unknown>): AlertaEstoqueItemDto | null {
  const id = texto(bruto.id);
  const produtoNome = texto(bruto.produtoNome);
  const tipoAlerta = umDe<TipoAlertaEstoque>(bruto.tipoAlerta, TIPOS_ALERTA_ESTOQUE);
  const severidade = umDe<SeveridadeAlertaEstoque>(bruto.severidade, SEVERIDADES_ALERTA_ESTOQUE);
  const status = umDe<StatusAlertaEstoque>(bruto.status, STATUS_ALERTA_ESTOQUE);
  const saldoAtual = numero(bruto.saldoAtual);
  if (!id || !produtoNome || !tipoAlerta || !severidade || !status || saldoAtual === null) return null;
  const lote = texto(bruto.numeroLote);
  const validade = texto(bruto.dataValidade);
  return {
    id,
    ubsId: texto(bruto.ubsId),
    produtoId: texto(bruto.produtoId),
    produtoNome,
    principioAtivo: texto(bruto.principioAtivo),
    apresentacao: texto(bruto.apresentacao),
    unidadeMedida: texto(bruto.unidadeMedida) || "un.",
    loteId: texto(bruto.loteId) || null,
    numeroLote: lote || null,
    fabricanteNome: texto(bruto.fabricanteNome) || null,
    tipoAlerta,
    severidade,
    status,
    titulo: texto(bruto.titulo),
    descricao: texto(bruto.descricao),
    saldoAtual,
    consumoMedioDiario: numero(bruto.consumoMedioDiario),
    coberturaDias: numero(bruto.coberturaDias) === null ? null : Math.trunc(numero(bruto.coberturaDias) as number),
    diasParaVencer: numero(bruto.diasParaVencer) === null ? null : Math.trunc(numero(bruto.diasParaVencer) as number),
    dataValidade: validade || null,
    lidoEm: texto(bruto.lidoEm) || null,
    criadoEm: texto(bruto.criadoEm),
    atualizadoEm: texto(bruto.atualizadoEm),
  };
}

export type PaginaAlertas = {
  itens: AlertaEstoqueItemDto[];
  total: number;
  pagina: number;
  totalPaginas: number;
};

export function lerPaginaAlertas(corpo: unknown): PaginaAlertas | null {
  if (!corpo || typeof corpo !== "object") return null;
  const lista = (corpo as { itens?: unknown }).itens;
  if (!Array.isArray(lista)) return null;
  const itens: AlertaEstoqueItemDto[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const lido = lerAlerta(item as Record<string, unknown>);
    if (lido) itens.push(lido);
  }
  const bruto = corpo as Record<string, unknown>;
  return {
    itens,
    total: inteiro(bruto.total) ?? itens.length,
    pagina: inteiro(bruto.pagina) ?? 1,
    totalPaginas: inteiro(bruto.totalPaginas) ?? 1,
  };
}
