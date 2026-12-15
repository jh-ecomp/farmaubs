import type { CicloHistoricoItemDto } from "@farmaubs/shared";
import {
  MotivoCancelamentoInvalidoException,
  UnidadeEscopoInvalidaException,
} from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";

/**
 * [IN-02 / RF013]: Caso de uso puro para cancelamento justificado de ciclo de inventário em andamento.
 */
export class CancelarCicloInventarioUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  /**
   * [IN-02 / RF013]: Cancela um ciclo EM_ANDAMENTO exigindo motivo >= 10 caracteres sem alterar saldos.
   * @param cicloId - Identificador UUID do ciclo.
   * @param motivoCancelamento - Justificativa do cancelamento.
   * @param unidadeIds - Lista de UBSs autorizadas para o usuário.
   * @returns Ciclo atualizado com status CANCELADO.
   * @throws {MotivoCancelamentoInvalidoException} Se o motivo tiver menos de 10 caracteres.
   */
  async execute(
    cicloId: string,
    motivoCancelamento: string,
    unidadeIds: string[],
  ): Promise<CicloHistoricoItemDto> {
    if (unidadeIds.length === 0) {
      throw new UnidadeEscopoInvalidaException(
        "Usuário não possui UBS vinculada para cancelar inventário",
      );
    }
    const motivo = motivoCancelamento?.trim() ?? "";
    if (motivo.length < 10) {
      throw new MotivoCancelamentoInvalidoException();
    }
    return this.repo.cancelarCiclo({
      cicloId,
      unidadeIds,
      motivoCancelamento: motivo,
    });
  }
}
