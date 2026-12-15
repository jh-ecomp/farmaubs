import type { HistoricoCiclosResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";
import { resolverUbsEscopo } from "./iniciar-ciclo-inventario.use-case";

/**
 * [IN-02 / RF014]: Caso de uso puro para listagem paginada do histórico de ciclos de inventário da UBS.
 */
export class ListarHistoricoCiclosUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  /**
   * [IN-02 / RF014]: Lista ciclos de inventário da UBS ordenados do mais recente ao mais antigo.
   * @param params - Parâmetros de paginação (`page`, `limit`) e `ubsId` opcional.
   * @param unidadeIds - Lista de UBSs autorizadas para o usuário.
   * @returns Página de ciclos com totalizadores.
   */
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
