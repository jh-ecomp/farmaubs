import type {
  FiltroMapaDivergencias,
  MapaDivergenciasResponseDto,
} from "@farmaubs/shared";
import { CicloNaoEncontradoException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioItensPort } from "../../domain/ports/inventario-itens.repository.port";

export class ConsultarMapaDivergenciasUseCase {
  constructor(private readonly repo: RepositorioInventarioItensPort) {}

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
