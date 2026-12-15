import type { AtaInventarioDetalhadaResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";

/**
 * [IN-04 / RF021 / RF028]: Caso de uso puro para consulta detalhada da Ata Oficial de Inventário.
 */
export class ConsultarAtaOficialUseCase {
  constructor(private readonly repo: RepositorioInventarioHomologacaoPort) {}

  /**
   * [IN-04 / RF021 / RF028]: Recupera a Ata Oficial e os itens divergentes de um ciclo homologado.
   * @param cicloId - UUID do ciclo de inventário.
   * @param unidadeIds - Lista de UBSs autorizadas para o usuário.
   * @returns Ata Oficial detalhada com hash SHA-256 e termo de declaração.
   * @throws {AtaNaoEncontradaException} Se não existir ata para o ciclo e UBSs informadas.
   */
  async execute(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<AtaInventarioDetalhadaResponseDto> {
    return this.repo.buscarAtaDetalhada(cicloId, unidadeIds);
  }
}
