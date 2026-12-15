import type {
  FiltroMapaDivergencias,
  MapaDivergenciasResponseDto,
} from "@farmaubs/shared";
import { CicloNaoEncontradoException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioItensPort } from "../../domain/ports/inventario-itens.repository.port";

/**
 * [IN-03 / RF013]: Caso de uso puro para consulta do mapa de conciliação e divergências do ciclo.
 */
export class ConsultarMapaDivergenciasUseCase {
  constructor(private readonly repo: RepositorioInventarioItensPort) {}

  /**
   * [IN-03 / RF013]: Lista itens do ciclo com filtros de conformidade/divergência e busca textual.
   * @param cicloId - UUID do ciclo de inventário.
   * @param params - Filtro de situação e termo de busca opcional.
   * @param unidadeIds - Lista de UBSs autorizadas para o usuário.
   * @returns Totalizadores e itens filtrados do mapa de divergências.
   * @throws {CicloNaoEncontradoException} Se o ciclo não existir para as UBSs informadas.
   */
  async execute(
    cicloId: string,
    params: { filtro?: FiltroMapaDivergencias; busca?: string },
    unidadeIds: string[],
  ): Promise<MapaDivergenciasResponseDto> {
    const status = await this.repo.buscarCicloStatus(cicloId, unidadeIds);
    if (!status) {
      throw new CicloNaoEncontradoException();
    }
    return this.repo.listarMapaDivergencias({
      cicloId,
      unidadeIds,
      filtro: params.filtro ?? "TODOS",
      busca: params.busca,
    });
  }
}
