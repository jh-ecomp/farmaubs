import type { MarcarTodosAlertasLidosResponseDto } from "@farmaubs/shared";
import type { RepositorioAlertasEstoquePort } from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class MarcarTodosAlertasLidosUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Marca todos os alertas ATIVO da UBS como LIDO em lote.
   * @param ubsInformada - Cabeçalho x-unidade-id (opcional para usuário com 1 UBS).
   * @param contexto - Sessão autenticada.
   * @param agora - Instante de confirmação de leitura.
   * @returns Quantidade de alertas atualizados e timestamp da marcação.
   */
  async execute(
    ubsInformada: string | undefined,
    contexto: ContextoUsuarioParametros,
    agora: Date = new Date(),
  ): Promise<MarcarTodosAlertasLidosResponseDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, true);
    const ubs = exigirUbsDoMunicipio(
      await this.parametrosRepo.buscarUbs(ubsId),
      contexto,
    );
    return this.alertasRepo.marcarTodosLidos(ubs.id, contexto.usuarioId, agora);
  }
}
