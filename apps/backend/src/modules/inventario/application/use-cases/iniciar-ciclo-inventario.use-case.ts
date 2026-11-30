import type { CicloAtivoResponseDto } from "@farmaubs/shared";
import { UnidadeEscopoInvalidaException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";

export interface ContextoUsuarioCiclo {
  usuarioId: string;
  municipioId: string;
  unidadeIds: string[];
}

export function resolverUbsEscopo(
  unidadeIds: string[],
  ubsIdInformada?: string,
): string {
  if (ubsIdInformada) {
    if (!unidadeIds.includes(ubsIdInformada)) {
      throw new UnidadeEscopoInvalidaException();
    }
    return ubsIdInformada;
  }
  if (unidadeIds.length === 0) {
    throw new UnidadeEscopoInvalidaException(
      "Usuário não possui UBS vinculada para operar inventário",
    );
  }
  return unidadeIds[0];
}

export class IniciarCicloInventarioUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  async execute(
    input: { observacoesAbertura?: string; ubsId?: string },
    contexto: ContextoUsuarioCiclo,
  ): Promise<CicloAtivoResponseDto> {
    const ubsId = resolverUbsEscopo(contexto.unidadeIds, input.ubsId);
    return this.repo.iniciarCicloComSnapshot({
      municipioId: contexto.municipioId,
      ubsId,
      abertoPorId: contexto.usuarioId,
      observacoesAbertura: input.observacoesAbertura,
    });
  }
}
