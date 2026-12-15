import type { CicloAtivoResponseDto } from "@farmaubs/shared";
import { UnidadeEscopoInvalidaException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";

export interface ContextoUsuarioCiclo {
  usuarioId: string;
  municipioId: string;
  unidadeIds: string[];
}

/**
 * [IN-02 / ADR-002]: Resolve a UBS alvo validando se pertence às unidades autorizadas do usuário.
 * @param unidadeIds - Lista de UUIDs de UBS vinculadas ao usuário.
 * @param ubsIdInformada - UUID opcional da UBS solicitada na requisição.
 * @returns UUID da UBS selecionada.
 * @throws {UnidadeEscopoInvalidaException} Se o usuário não possuir UBS ou informar UBS fora do escopo.
 */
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

/**
 * [IN-02 / RF013]: Caso de uso puro para abertura de ciclo de inventário mensal com snapshot de lotes ativos.
 */
export class IniciarCicloInventarioUseCase {
  constructor(private readonly repo: RepositorioInventarioCiclosPort) {}

  /**
   * [IN-02 / RF013]: Inicia novo ciclo EM_ANDAMENTO e congela saldos teóricos dos lotes ativos da UBS.
   * @param input - Observações de abertura e UBS opcional.
   * @param contexto - Identificadores do usuário, município e UBSs autorizadas.
   * @returns Ciclo ativo recém-criado com totalizadores iniciais.
   * @throws {CicloAtivoJaExistenteException} Se já houver ciclo EM_ANDAMENTO na UBS.
   */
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
