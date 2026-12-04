import type { ResumoAlertasUbsDto } from "@farmaubs/shared";
import type { RepositorioAlertasEstoquePort } from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class ObterResumoAlertasUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Retorna os contadores consolidados de alertas abertos da UBS.
   * @param ubsInformada - Cabeçalho x-unidade-id (opcional para usuário com 1 UBS).
   * @param contexto - Sessão autenticada.
   * @returns Contadores de ativos, não lidos, críticos, atenção e por categoria.
   * @throws {UbsNaoInformadaException | UbsForaDoEscopoException | UbsNaoEncontradaException}
   */
  async execute(
    ubsInformada: string | undefined,
    contexto: ContextoUsuarioParametros,
  ): Promise<ResumoAlertasUbsDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, true);
    const ubs = exigirUbsDoMunicipio(
      await this.parametrosRepo.buscarUbs(ubsId),
      contexto,
    );
    return this.alertasRepo.obterResumo(ubs.id);
  }
}
