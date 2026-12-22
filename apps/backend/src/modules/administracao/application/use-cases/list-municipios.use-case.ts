import { Inject, Injectable } from "@nestjs/common";
import type { MunicipioDto } from "@farmaubs/shared";
import {
  REPOSITORIO_MUNICIPIO_PORT,
  type RepositorioMunicipioPort,
} from "../../domain/ports/municipio.repository.port";

@Injectable()
export class ListMunicipiosUseCase {
  constructor(
    @Inject(REPOSITORIO_MUNICIPIO_PORT)
    private readonly municipioRepo: RepositorioMunicipioPort,
  ) {}

  /**
   * [RF001 / RF026]: Lista municípios ativos (padrão) ou todos quando incluirInativos=true.
   * @param incluirInativos - Quando true, inclui municípios inativos para gestão administrativa.
   * @returns Lista de municípios ordenados alfabeticamente.
   */
  async executar(incluirInativos = false): Promise<MunicipioDto[]> {
    if (incluirInativos) {
      return this.municipioRepo.listarTodos();
    }
    return this.municipioRepo.listarAtivos();
  }
}
