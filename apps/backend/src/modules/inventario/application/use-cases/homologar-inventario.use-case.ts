import type { HomologarInventarioResponseDto } from "@farmaubs/shared";
import { UnidadeEscopoInvalidaException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";

export class HomologarInventarioUseCase {
  constructor(private readonly repo: RepositorioInventarioHomologacaoPort) {}

  async execute(
    cicloId: string,
    contexto: { usuarioId: string; unidadeIds: string[] },
  ): Promise<HomologarInventarioResponseDto> {
    if (contexto.unidadeIds.length === 0) {
      throw new UnidadeEscopoInvalidaException(
        "Usuário não possui UBS vinculada para homologar inventário",
      );
    }
    return this.repo.homologarCicloAtomico({
      cicloId,
      usuarioId: contexto.usuarioId,
      unidadeIds: contexto.unidadeIds,
    });
  }
}
