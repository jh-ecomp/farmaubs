import type { AtaInventarioDetalhadaResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";

export class ConsultarAtaOficialUseCase {
  constructor(private readonly repo: RepositorioInventarioHomologacaoPort) {}

  async execute(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<AtaInventarioDetalhadaResponseDto> {
    return this.repo.buscarAtaDetalhada(cicloId, unidadeIds);
  }
}
