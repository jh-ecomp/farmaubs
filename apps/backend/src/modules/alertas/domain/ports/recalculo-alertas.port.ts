import type { ResumoRecalculoAlertasDto } from "@farmaubs/shared";

export const RECALCULO_ALERTAS_PORT = Symbol("RECALCULO_ALERTAS_PORT");

/**
 * [RF027]: Ponto de extensão para o motor de avaliação de alertas (AL-03).
 * Deve executar na mesma transação de quem o chama.
 */
export interface RecalculoAlertasPort {
  recalcular(params: {
    municipioId: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto>;
}
