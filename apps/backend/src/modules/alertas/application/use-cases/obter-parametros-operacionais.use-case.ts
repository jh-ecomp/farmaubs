import type { ParametrosOperacionaisUbsDto } from "@farmaubs/shared";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import { montarParametrosDto } from "./montar-parametros-dto";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class ObterParametrosOperacionaisUseCase {
  constructor(
    private readonly repositorio: RepositorioParametrosOperacionaisPort,
  ) {}

  /**
   * [RF027]: Consulta os parâmetros da UBS; sem linha gravada, devolve os padrões sem persistir.
   * @param ubsInformada - Cabeçalho x-unidade-id, opcional para quem tem uma única UBS.
   * @param contexto - Sessão do usuário.
   * @returns Parâmetros vigentes da UBS.
   * @throws {UbsNaoInformadaException | UbsForaDoEscopoException | UbsNaoEncontradaException}
   */
  async execute(
    ubsInformada: string | undefined,
    contexto: ContextoUsuarioParametros,
  ): Promise<ParametrosOperacionaisUbsDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, true);
    const ubs = exigirUbsDoMunicipio(
      await this.repositorio.buscarUbs(ubsId),
      contexto,
    );
    return montarParametrosDto(
      ubs,
      await this.repositorio.buscarPorUbs(ubs.id),
    );
  }
}
