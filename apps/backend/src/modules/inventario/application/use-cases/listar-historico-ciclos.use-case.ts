import type { HistoricoCiclosResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";
import { resolverUbsEscopo } from "./iniciar-ciclo-inventario.use-case";

export class ListarHistoricoCiclosUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  async execute(
    params: { page?: number; limit?: number; ubsId?: string },
    unidadeIds: string[],
  ): Promise<HistoricoCiclosResponseDto> {
    const ubsId = resolverUbsEscopo(unidadeIds, params.ubsId);
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    return this.repo.listarHistoricoPorUbs({ ubsId, page, limit });
  }
}
