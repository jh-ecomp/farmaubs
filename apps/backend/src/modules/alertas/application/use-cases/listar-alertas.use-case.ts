import type { ListarAlertasPaginadoDto } from "@farmaubs/shared";
import type {
  FiltrosListarAlertas,
  RepositorioAlertasEstoquePort,
} from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class ListarAlertasUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Lista alertas abertos (ATIVO e LIDO) da UBS paginados e filtrados.
   * @param ubsInformada - Cabeçalho x-unidade-id (opcional para usuário com 1 UBS).
   * @param filtros - Filtros de aba, severidade, leitura, busca e paginação.
   * @param contexto - Sessão autenticada.
   * @returns Lista paginada ordenada por severidade CRITICO primeiro e menor cobertura/validade.
   * @throws {UbsNaoInformadaException | UbsForaDoEscopoException | UbsNaoEncontradaException}
   */
  async execute(
    ubsInformada: string | undefined,
    filtros: FiltrosListarAlertas,
    contexto: ContextoUsuarioParametros,
  ): Promise<ListarAlertasPaginadoDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, true);
    const ubs = exigirUbsDoMunicipio(
      await this.parametrosRepo.buscarUbs(ubsId),
      contexto,
    );
    return this.alertasRepo.listarPaginado(ubs.id, filtros);
  }
}
