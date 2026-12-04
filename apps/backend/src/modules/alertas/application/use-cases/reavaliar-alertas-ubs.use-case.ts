import type { ResumoAlertasUbsDto } from "@farmaubs/shared";
import type { RepositorioAlertasEstoquePort } from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import { AvaliarAlertasUbsUseCase } from "./avaliar-alertas-ubs.use-case";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class ReavaliarAlertasUbsUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
    private readonly avaliarAlertasUseCase: AvaliarAlertasUbsUseCase,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF009]: Executa reavaliação sob demanda da UBS e devolve o resumo atualizado.
   * Exige cabeçalho x-unidade-id explícito, espelhando o PUT /alertas/parametros.
   * @param ubsInformada - Cabeçalho x-unidade-id, obrigatório.
   * @param contexto - Sessão autenticada.
   * @param agora - Instante de referência (injetável para testes).
   * @returns Resumo consolidado de alertas após a reavaliação.
   * @throws {UbsNaoInformadaException | UbsForaDoEscopoException | UbsNaoEncontradaException}
   */
  async execute(
    ubsInformada: string | undefined,
    contexto: ContextoUsuarioParametros,
    agora: Date = new Date(),
  ): Promise<ResumoAlertasUbsDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, false);
    const ubs = exigirUbsDoMunicipio(
      await this.parametrosRepo.buscarUbs(ubsId),
      contexto,
    );
    await this.avaliarAlertasUseCase.execute(ubs.id, agora);
    return this.alertasRepo.obterResumo(ubs.id);
  }
}
