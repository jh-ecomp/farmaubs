import type { ConsultarCicloAtivoResponseDto } from "@farmaubs/shared";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";
import { resolverUbsEscopo } from "./iniciar-ciclo-inventario.use-case";

/**
 * [IN-02 / RF013]: Caso de uso puro para consulta do ciclo de inventário ativo da UBS.
 */
export class ConsultarCicloAtivoUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  /**
   * [IN-02 / RF013]: Busca o ciclo EM_ANDAMENTO da UBS e seu progresso percentual.
   * @param unidadeIds - Lista de UBSs vinculadas ao usuário autenticado.
   * @param ubsId - UUID opcional da UBS alvo.
   * @returns Objeto contendo `cicloAtivo` ou `null`.
   * @throws {UnidadeEscopoInvalidaException} Se a UBS informada estiver fora do escopo.
   */
  async execute(
    unidadeIds: string[],
    ubsId?: string,
  ): Promise<ConsultarCicloAtivoResponseDto> {
    const ubsAlvo = resolverUbsEscopo(unidadeIds, ubsId);
    const cicloAtivo = await this.repo.buscarAtivoPorUbs(ubsAlvo);
    return { cicloAtivo };
  }
}
