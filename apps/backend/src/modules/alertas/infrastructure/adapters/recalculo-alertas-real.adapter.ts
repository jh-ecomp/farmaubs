import { Injectable } from "@nestjs/common";
import type { ResumoRecalculoAlertasDto } from "@farmaubs/shared";
import { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import type { RecalculoAlertasPort } from "../../domain/ports/recalculo-alertas.port";

/**
 * [AL-03 / RF022 / RF023 / RF027]: Adaptador real do motor de avaliação de alertas pela porta RecalculoAlertasPort.
 * Executa na mesma transação do chamador via AvaliarAlertasUbsUseCase e TransactionContext.
 */
@Injectable()
export class RecalculoAlertasRealAdapter implements RecalculoAlertasPort {
  constructor(
    private readonly avaliarAlertasUbsUseCase: AvaliarAlertasUbsUseCase,
  ) {}

  /**
   * [AL-03 / RF027]: Executa a avaliação completa da UBS e retorna o resumo do recálculo.
   * @param params - Município e UBS avaliada.
   * @returns Contagem de alertas abertos, resolvidos e total ativo.
   */
  async recalcular(params: {
    municipioId: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto> {
    return this.avaliarAlertasUbsUseCase.execute(params.ubsId);
  }
}
