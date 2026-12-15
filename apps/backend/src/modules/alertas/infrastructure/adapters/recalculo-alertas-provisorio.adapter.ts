import { Injectable } from "@nestjs/common";
import type { ResumoRecalculoAlertasDto } from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import type { RecalculoAlertasPort } from "../../domain/ports/recalculo-alertas.port";

/**
 * [RF027]: Adaptador PROVISÓRIO do recálculo de alertas, válido até a AL-03.
 * Não avalia regras nem grava no outbox: não abre nem resolve alertas. Apenas informa
 * quantos alertas não resolvidos (ATIVO ou LIDO) a UBS tem, lidos na transação da requisição.
 * A AL-03 substitui este adaptador pelo motor de avaliação real.
 */
@Injectable()
export class RecalculoAlertasProvisorioAdapter implements RecalculoAlertasPort {
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [RF027]: Devolve o resumo sem alterar alertas.
   * @param params - Município e UBS cujos parâmetros acabaram de ser gravados.
   * @returns alertasAbertos e alertasResolvidos zerados; totalAtivos com a contagem real.
   */
  async recalcular(params: {
    municipioId: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto> {
    const manager = this.transactionContext.getManager();
    const rows = await manager.query(
      `SELECT COUNT(*)::int AS total
         FROM public.alertas_estoque
        WHERE municipio_id = $1::uuid
          AND ubs_id = $2::uuid
          AND status IN ('ATIVO', 'LIDO')`,
      [params.municipioId, params.ubsId],
    );

    return {
      alertasAbertos: 0,
      alertasResolvidos: 0,
      totalAtivos: Number(rows[0]?.total ?? 0),
    };
  }
}
