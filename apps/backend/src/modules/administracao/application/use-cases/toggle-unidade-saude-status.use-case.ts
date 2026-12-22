import type {
  AlterarStatusUnidadeSaudeDto,
  UnidadeSaudeDto,
} from "@farmaubs/shared";
import {
  MunicipioInativoParaReativacaoException,
  UnidadeSaudeNaoEncontradaException,
} from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import type { RepositorioUnidadeSaudePort } from "../../domain/ports/unidade-saude.repository.port";

export class ToggleUnidadeSaudeStatusUseCase {
  constructor(
    private readonly unidadeSaudeRepo: RepositorioUnidadeSaudePort,
    private readonly municipioRepo: RepositorioMunicipioPort,
  ) {}

  /**
   * [RF026 / Soft Delete]: Ativa ou inativa logicamente uma UBS, garantindo integridade com o município.
   * @param id - UUID da UBS.
   * @param dto - Novo status lógico (`ativo`).
   * @returns UBS com status atualizado.
   * @throws {UnidadeSaudeNaoEncontradaException} Quando a UBS não existe.
   * @throws {MunicipioInativoParaReativacaoException} Ao tentar reativar UBS de município inativo.
   */
  async executar(
    id: string,
    dto: AlterarStatusUnidadeSaudeDto,
  ): Promise<UnidadeSaudeDto> {
    const existente = await this.unidadeSaudeRepo.buscarPorId(id);
    if (!existente) {
      throw new UnidadeSaudeNaoEncontradaException();
    }

    if (dto.ativo) {
      const municipioAtivo = await this.municipioRepo.buscarAtivoPorId(
        existente.municipioId,
      );
      if (!municipioAtivo) {
        throw new MunicipioInativoParaReativacaoException();
      }
    }

    const atualizada = await this.unidadeSaudeRepo.atualizarStatus(
      id,
      dto.ativo,
    );
    if (!atualizada) {
      throw new UnidadeSaudeNaoEncontradaException();
    }

    return atualizada;
  }
}
