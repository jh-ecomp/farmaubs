import {
  JUSTIFICATIVA_AJUSTE_MIN,
  JUSTIFICATIVA_AJUSTE_MIN_OUTRO,
  motivoCompativelComTipo,
  saldoSuficiente,
  validarJustificativaAjuste,
  type AjusteEstoqueResultadoDto,
  type MotivoAjuste,
  type TipoOperacaoAjuste,
} from "@farmaubs/shared";
import type { LinhaEstoque } from "./estoque-metricas";

export const ROTULOS_MOTIVO_AJUSTE: Record<MotivoAjuste, string> = {
  CORRECAO_INVENTARIO: "Correção de Inventário",
  DEVOLUCAO_PACIENTE: "Devolução de Paciente",
  VENCIMENTO: "Validade Vencida",
  AVARIA_FISICA: "Avaria Física / Quebra",
  EXTRAVIO: "Extravio",
  RECOLHIMENTO_SANITARIO: "Recolhimento Sanitário",
  OUTRO: "Outro",
};

/** [ES-MOB-04]: O teclado numérico só deixa passar um inteiro maior que zero. */
export function quantidadeAjuste(texto: string): number | null {
  if (!/^\d+$/.test(texto)) return null;
  const quantidade = Number(texto);
  if (!Number.isInteger(quantidade) || quantidade < 1) return null;
  return quantidade;
}

/** [ES-MOB-04]: A frase do cenário de saída acima do saldo. Entrada não bloqueia por saldo. */
export function mensagemSaldoAjuste(saldoAtual: number, quantidade: number | null, tipo: TipoOperacaoAjuste): string | null {
  if (tipo !== "SAIDA" || quantidade === null || saldoSuficiente(saldoAtual, quantidade)) return null;
  return `Quantidade de saída não pode ser maior que o saldo atual (${saldoAtual})`;
}

export function contadorJustificativa(motivo: string, texto: string): string {
  const minimo = motivo === "OUTRO" ? JUSTIFICATIVA_AJUSTE_MIN_OUTRO : JUSTIFICATIVA_AJUSTE_MIN;
  return `${texto.trim().length}/${minimo} mín.`;
}

/** [ES-MOB-04]: Trocar Entrada/Saída troca o motivo quando o atual não existe na lista nova. */
export function motivoAoTrocar(tipo: TipoOperacaoAjuste, motivo: MotivoAjuste): MotivoAjuste {
  if (motivoCompativelComTipo(tipo, motivo)) return motivo;
  return tipo === "ENTRADA" ? "CORRECAO_INVENTARIO" : "AVARIA_FISICA";
}

/** [ES-MOB-05]: Motivo da ficha no mesmo texto do formulário. Código desconhecido aparece como veio. */
export function rotuloMotivoMovimento(motivo: string | undefined): string | null {
  if (!motivo) return null;
  return ROTULOS_MOTIVO_AJUSTE[motivo as keyof typeof ROTULOS_MOTIVO_AJUSTE] ?? motivo;
}

export function podeConfirmarAjuste(entrada: {
  tipo: TipoOperacaoAjuste;
  quantidade: number | null;
  saldoAtual: number;
  motivo: MotivoAjuste;
  justificativa: string;
  enviando: boolean;
}): boolean {
  if (entrada.enviando || entrada.quantidade === null) return false;
  if (!motivoCompativelComTipo(entrada.tipo, entrada.motivo)) return false;
  if (mensagemSaldoAjuste(entrada.saldoAtual, entrada.quantidade, entrada.tipo)) return false;
  return validarJustificativaAjuste(entrada.motivo, entrada.justificativa) === null;
}

/** [ES-MOB-04]: O número do lote na lista muda na hora. Saldo zero sai da gaveta. */
export function aplicarSaldoDoAjuste(linhas: LinhaEstoque[], loteId: string, saldoAtualizado: number): LinhaEstoque[] {
  if (!Number.isFinite(saldoAtualizado) || saldoAtualizado < 0) return linhas;
  return linhas.map((item) => {
    const alvo = item.lotes.find((lote) => lote.id === loteId);
    if (!alvo) return item;
    const lotes = saldoAtualizado > 0
      ? item.lotes.map((lote) => (lote.id === loteId ? { ...lote, saldoAtual: saldoAtualizado } : lote))
      : item.lotes.filter((lote) => lote.id !== loteId);
    return { ...item, lotes, saldoTotal: item.saldoTotal + (saldoAtualizado - alvo.saldoAtual) };
  });
}

export function lerAjuste(data: unknown): AjusteEstoqueResultadoDto | null {
  if (!data || typeof data !== "object") return null;
  const origem = data as Record<string, unknown>;
  const saldoAtualizado = typeof origem.saldoAtualizado === "number" ? origem.saldoAtualizado : null;
  const quantidadeAjustada = typeof origem.quantidadeAjustada === "number" ? origem.quantidadeAjustada : null;
  const tipo = origem.tipoOperacao === "ENTRADA" || origem.tipoOperacao === "SAIDA" ? origem.tipoOperacao : null;
  if (
    typeof origem.movimentacaoId !== "string" ||
    typeof origem.loteId !== "string" ||
    saldoAtualizado === null ||
    quantidadeAjustada === null ||
    !tipo ||
    typeof origem.motivo !== "string" ||
    typeof origem.justificativa !== "string"
  ) {
    return null;
  }
  const realizadoPor = origem.realizadoPor as { id?: unknown; nome?: unknown } | undefined;
  return {
    movimentacaoId: origem.movimentacaoId,
    loteId: origem.loteId,
    tipoOperacao: tipo,
    quantidadeAjustada,
    saldoAnterior: typeof origem.saldoAnterior === "number" ? origem.saldoAnterior : 0,
    saldoAtualizado,
    motivo: origem.motivo as MotivoAjuste,
    justificativa: origem.justificativa,
    realizadoPor: {
      id: typeof realizadoPor?.id === "string" ? realizadoPor.id : "",
      nome: typeof realizadoPor?.nome === "string" ? realizadoPor.nome : "",
    },
    dataHora: typeof origem.dataHora === "string" ? origem.dataHora : "",
  };
}
