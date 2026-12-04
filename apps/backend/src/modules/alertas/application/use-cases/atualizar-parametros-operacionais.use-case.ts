import {
  TipoOperacaoAuditoria,
  type AtualizarParametrosOperacionaisComando,
  type AtualizarParametrosResultadoDto,
} from "@farmaubs/shared";
import type { AuditRepositoryPort } from "../../../acesso/domain/ports/audit.repository.port";
import { ParametrosOperacionaisUbs } from "../../domain/entities/parametros-operacionais-ubs.entity";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import type { RecalculoAlertasPort } from "../../domain/ports/recalculo-alertas.port";
import { montarParametrosDto } from "./montar-parametros-dto";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class AtualizarParametrosOperacionaisUseCase {
  constructor(
    private readonly repositorio: RepositorioParametrosOperacionaisPort,
    private readonly auditoria: AuditRepositoryPort,
    private readonly recalculo: RecalculoAlertasPort,
  ) {}

  /**
   * [RF026 / RF027 / RF028 / NF018]: Grava parâmetros e CAF, audita e aciona o recálculo na transação da requisição.
   * Erros não são capturados, para que a transação inteira seja desfeita.
   * @param ubsInformada - Cabeçalho x-unidade-id, obrigatório.
   * @param comando - Novos valores.
   * @param contexto - Sessão do usuário.
   * @returns Parâmetros gravados e resumo do recálculo.
   * @throws {UbsNaoInformadaException | UbsForaDoEscopoException | UbsNaoEncontradaException | ParametrosInvalidosException}
   */
  async execute(
    ubsInformada: string | undefined,
    comando: AtualizarParametrosOperacionaisComando,
    contexto: ContextoUsuarioParametros,
  ): Promise<AtualizarParametrosResultadoDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, false);
    const { valores } = ParametrosOperacionaisUbs.criar(comando);
    const ubs = exigirUbsDoMunicipio(
      await this.repositorio.bloquearUbs(ubsId),
      contexto,
    );

    const anterior = await this.repositorio.buscarPorUbs(ubs.id);
    const valoresAnteriores =
      anterior?.valores ??
      ParametrosOperacionaisUbs.padrao(ubs.cafLeadTimeDays).valores;

    await this.repositorio.salvar({
      municipioId: ubs.municipioId,
      ubsId: ubs.id,
      usuarioId: contexto.usuarioId,
      valores,
    });
    await this.repositorio.atualizarCafLeadTimeUbs(
      ubs.id,
      valores.cafLeadTimeDays,
    );
    await this.auditoria.registrar({
      usuarioExecutorId: contexto.usuarioId,
      // audit_logs exige um usuário alvo; a ação recai sobre a UBS (em detalhes).
      usuarioAlvoId: contexto.usuarioId,
      tipoOperacao: TipoOperacaoAuditoria.ATUALIZACAO_PARAMETROS_UBS,
      detalhes: {
        ubsId: ubs.id,
        municipioId: ubs.municipioId,
        linhaExistia: anterior !== null,
        before: valoresAnteriores,
        after: valores,
      },
    });
    const resumoRecalculo = await this.recalculo.recalcular({
      municipioId: ubs.municipioId,
      ubsId: ubs.id,
    });

    const salvo = await this.repositorio.buscarPorUbs(ubs.id);
    if (!salvo) {
      throw new Error("Parâmetros não encontrados após a gravação");
    }
    return {
      parametros: montarParametrosDto(
        { ...ubs, cafLeadTimeDays: valores.cafLeadTimeDays },
        salvo,
      ),
      resumoRecalculo,
    };
  }
}
