import {
  JANELAS_CONSUMO_PERMITIDAS,
  type AtualizarParametrosOperacionaisComando,
  type AtualizarParametrosResultadoDto,
  type JanelaConsumoPermitida,
  type ParametrosOperacionaisUbsDto,
  type ResumoRecalculoAlertasDto,
} from "@farmaubs/shared";

export const TEXTO_SALVAR_PARAMETROS = "Salvar";
export const TEXTO_SOMENTE_LEITURA =
  "Apenas o Farmacêutico Responsável ou o Administrador podem alterar os parâmetros operacionais da UBS.";

/**
 * [AL-MOB-03]: Edição só para administrador e farmacêutico responsável.
 * @param perfil - perfilCodigo da sessão.
 * @returns True quando o botão Salvar pode aparecer.
 */
export function podeEditarParametros(perfil: string): boolean {
  return perfil === "ADMINISTRADOR" || perfil === "FARMACEUTICO_RESPONSAVEL";
}

/**
 * [AL-MOB-03]: Soma ou subtrai um passo e permanece dentro da faixa.
 * @param atual - Texto do campo.
 * @param passo - 1 ou -1.
 * @param min - Mínimo da faixa.
 * @param max - Máximo da faixa.
 * @returns Novo valor em texto.
 */
export function ajustarInteiro(atual: string, passo: number, min: number, max: number): string {
  const base = Number.parseInt(atual, 10);
  const n = Number.isInteger(base) ? base : min;
  return String(Math.min(max, Math.max(min, n + passo)));
}

/**
 * [AL-MOB-03]: Confirmação com o total de alertas ativos depois do recálculo.
 * @param resumo - Contadores devolvidos pelo PUT.
 * @returns Texto do aviso.
 */
export function textoConfirmacaoParametros(resumo: ResumoRecalculoAlertasDto): string {
  return `Parâmetros salvos. Alertas ativos: ${resumo.totalAtivos}. ${resumo.alertasAbertos} novos, ${resumo.alertasResolvidos} resolvidos.`;
}

/**
 * [AL-MOB-03]: Lê o GET /alertas/parametros.
 * @param valor - Corpo JSON.
 * @returns Parâmetros, ou null se o corpo não bater com o contrato.
 */
export function lerParametros(valor: unknown): ParametrosOperacionaisUbsDto | null {
  if (!valor || typeof valor !== "object") return null;
  const linha = valor as Record<string, unknown>;
  const comando = lerComando(linha);
  if (!comando || typeof linha.ubsId !== "string" || typeof linha.ubsNome !== "string") return null;
  if (typeof linha.pontoPedidoDias !== "number") return null;
  return {
    ...comando,
    ubsId: linha.ubsId,
    ubsNome: linha.ubsNome,
    pontoPedidoDias: linha.pontoPedidoDias,
    atualizadoEm: typeof linha.atualizadoEm === "string" ? linha.atualizadoEm : null,
    atualizadoPorNome: typeof linha.atualizadoPorNome === "string" ? linha.atualizadoPorNome : null,
  };
}

/**
 * [AL-MOB-03]: Lê o PUT /alertas/parametros.
 * @param valor - Corpo JSON.
 * @returns Resultado com o resumo do recálculo, ou null.
 */
export function lerResultadoParametros(valor: unknown): AtualizarParametrosResultadoDto | null {
  if (!valor || typeof valor !== "object") return null;
  const linha = valor as Record<string, unknown>;
  const parametros = lerParametros(linha.parametros);
  const resumo = lerResumo(linha.resumoRecalculo);
  if (!parametros || !resumo) return null;
  return { parametros, resumoRecalculo: resumo };
}

function lerComando(linha: Record<string, unknown>): AtualizarParametrosOperacionaisComando | null {
  if (!inteiro(linha.limiarVencimentoDias) || !inteiro(linha.estoqueSegurancaDias) || !inteiro(linha.cafLeadTimeDays)) {
    return null;
  }
  if (!JANELAS_CONSUMO_PERMITIDAS.includes(linha.janelaConsumoDias as JanelaConsumoPermitida)) return null;
  if (typeof linha.notificarEmailVencimento !== "boolean" || typeof linha.notificarEmailRuptura !== "boolean") return null;
  return {
    limiarVencimentoDias: linha.limiarVencimentoDias as number,
    estoqueSegurancaDias: linha.estoqueSegurancaDias as number,
    cafLeadTimeDays: linha.cafLeadTimeDays as number,
    janelaConsumoDias: linha.janelaConsumoDias as JanelaConsumoPermitida,
    notificarEmailVencimento: linha.notificarEmailVencimento,
    notificarEmailRuptura: linha.notificarEmailRuptura,
  };
}

function lerResumo(valor: unknown): ResumoRecalculoAlertasDto | null {
  if (!valor || typeof valor !== "object") return null;
  const linha = valor as Record<string, unknown>;
  if (!inteiro(linha.alertasAbertos) || !inteiro(linha.alertasResolvidos) || !inteiro(linha.totalAtivos)) return null;
  return {
    alertasAbertos: linha.alertasAbertos as number,
    alertasResolvidos: linha.alertasResolvidos as number,
    totalAtivos: linha.totalAtivos as number,
  };
}

function inteiro(valor: unknown): boolean {
  return typeof valor === "number" && Number.isInteger(valor);
}
