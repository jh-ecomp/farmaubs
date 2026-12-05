import type { HomologarInventarioResponseDto } from "@farmaubs/shared";
import { UnidadeEscopoInvalidaException } from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";
import {
  recalcularAlertasSemInterromper,
  type RecalculoAlertasLoggerPort,
  type RecalculoAlertasPort,
} from "../../../alertas/domain/ports/recalculo-alertas.port";

/**
 * [IN-04 / RF013 / RF028]: Caso de uso puro para homologação atômica do ciclo de inventário mensal.
 */
export class HomologarInventarioUseCase {
  constructor(
    private readonly repo: RepositorioInventarioHomologacaoPort,
    private readonly logger?: RecalculoAlertasLoggerPort,
    private readonly recalculoAlertas?: RecalculoAlertasPort,
  ) {}

  /**
   * [IN-04 / RF013 / RF028]: Homologa o ciclo, ajusta saldos dos lotes e emite a Ata Oficial com SHA-256.
   * @param cicloId - UUID do ciclo EM_ANDAMENTO.
   * @param contexto - Identificador do farmacêutico responsável e UBSs autorizadas.
   * @returns Dados do ciclo homologado e resumo da Ata Oficial gerada.
   * @throws {CicloComItensPendentesException | DivergenciaSemJustificativaException} Se houver pendências.
   */
  async execute(
    cicloId: string,
    contexto: { usuarioId: string; unidadeIds: string[] },
  ): Promise<HomologarInventarioResponseDto> {
    if (contexto.unidadeIds.length === 0) {
      throw new UnidadeEscopoInvalidaException(
        "Usuário não possui UBS vinculada para homologar inventário",
      );
    }
    const resultado = await this.repo.homologarCicloAtomico({
      cicloId,
      usuarioId: contexto.usuarioId,
      unidadeIds: contexto.unidadeIds,
    });

    if (resultado.ubsId) {
      await recalcularAlertasSemInterromper(
        this.recalculoAlertas,
        this.logger,
        { ubsId: resultado.ubsId },
        "homologação de inventário",
      );
    }

    return resultado;
  }
}
