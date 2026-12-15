import type { ResumoRecalculoAlertasDto } from "@farmaubs/shared";

export const RECALCULO_ALERTAS_PORT = Symbol("RECALCULO_ALERTAS_PORT");

export interface RecalculoAlertasLoggerPort {
  error(message: string, trace?: string): void;
}

/**
 * [RF027]: Ponto de extensão para o motor de avaliação de alertas (AL-03).
 * Deve executar na mesma transação de quem o chama.
 */
export interface RecalculoAlertasPort {
  recalcular(params: {
    municipioId?: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto>;
}

/**
 * [RF027]: Executa o recálculo de alertas sem propagar falha para a mutação de origem,
 * registrando o erro no logger da aplicação.
 * @param recalculo - Adaptador opcional de recálculo de alertas.
 * @param logger - Logger opcional da operação.
 * @param params - UBS avaliada (e município opcional).
 * @param origem - Nome da operação chamadora para contexto do log.
 */
export async function recalcularAlertasSemInterromper(
  recalculo: RecalculoAlertasPort | undefined,
  logger: RecalculoAlertasLoggerPort | undefined,
  params: { municipioId?: string; ubsId: string },
  origem: string,
): Promise<void> {
  if (!recalculo) return;
  try {
    await recalculo.recalcular(params);
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    const trace = error instanceof Error ? error.stack : undefined;
    logger?.error(
      `Falha ao recalcular alertas após ${origem} (ubsId=${params.ubsId}): ${mensagem}`,
      trace,
    );
  }
}
