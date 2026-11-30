import type { CicloHistoricoItemDto } from "@farmaubs/shared";
import {
  MotivoCancelamentoInvalidoException,
  UnidadeEscopoInvalidaException,
} from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";

export class CancelarCicloInventarioUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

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
