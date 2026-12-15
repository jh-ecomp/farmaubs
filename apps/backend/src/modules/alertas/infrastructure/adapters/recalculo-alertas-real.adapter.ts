import { Injectable } from "@nestjs/common";
import type { ResumoRecalculoAlertasDto } from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import type { RecalculoAlertasPort } from "../../domain/ports/recalculo-alertas.port";

/**
 * [AL-03 / RF022 / RF023 / RF027]: Adaptador real do motor de avaliação de alertas pela porta RecalculoAlertasPort.
 * Executa dentro de SAVEPOINT sobre a transação da requisição via TransactionContext,
 * garantindo ROLLBACK TO SAVEPOINT e propagação de erro em caso de falha.
 */
@Injectable()
export class RecalculoAlertasRealAdapter implements RecalculoAlertasPort {
  constructor(
    private readonly avaliarAlertasUbsUseCase: AvaliarAlertasUbsUseCase,
    private readonly transactionContext: TransactionContext,
  ) {}

  /**
   * [AL-03 / RF027]: Executa a avaliação completa da UBS em subtransação (SAVEPOINT) e retorna o resumo.
   * @param params - UBS avaliada (e município opcional).
   * @returns Contagem de alertas abertos, resolvidos e total ativo.
   * @throws Propaga qualquer erro após desfazer o SAVEPOINT para preservar a decisão do chamador.
   */
  async recalcular(params: {
    municipioId?: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto> {
    const manager = this.transactionContext.getManager();
    return manager.transaction(async () =>
      this.avaliarAlertasUbsUseCase.execute(params.ubsId),
    );
  }
}
