import type { ConsultarCicloAtivoResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";
import { resolverUbsEscopo } from "./iniciar-ciclo-inventario.use-case";

export class ConsultarCicloAtivoUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  async execute(
    unidadeIds: string[],
    ubsId?: string,
  ): Promise<ConsultarCicloAtivoResponseDto> {
    const ubsAlvo = resolverUbsEscopo(unidadeIds, ubsId);
    const cicloAtivo = await this.repo.buscarAtivoPorUbs(ubsAlvo);
    return { cicloAtivo };
  }
}
