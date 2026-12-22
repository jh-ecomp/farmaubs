import type {
  AlterarStatusMunicipioDto,
  MunicipioDto,
} from "@farmaubs/shared";
import { MunicipioNaoEncontradoException } from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";

export class ToggleMunicipioStatusUseCase {
  constructor(private readonly municipioRepo: RepositorioMunicipioPort) {}

  /**
   * [RF026 / Soft Delete]: Ativa ou inativa logicamente um município sem excluir registros históricos.
   * @param id - UUID do município.
   * @param dto - Novo status lógico (`ativo`).
   * @returns Município com status atualizado.
   * @throws {MunicipioNaoEncontradoException} Quando o município não existe.
   */
  async executar(
    id: string,
    dto: AlterarStatusMunicipioDto,
  ): Promise<MunicipioDto> {
    const existente = await this.municipioRepo.buscarPorId(id);
    if (!existente) {
      throw new MunicipioNaoEncontradoException("Município não encontrado.");
    }

    const atualizado = await this.municipioRepo.atualizarStatus(id, dto.ativo);
    if (!atualizado) {
      throw new MunicipioNaoEncontradoException("Município não encontrado.");
    }

    return atualizado;
  }
}
