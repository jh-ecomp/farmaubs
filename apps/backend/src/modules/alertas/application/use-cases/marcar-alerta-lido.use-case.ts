import type { MarcarAlertaLidoResponseDto } from "@farmaubs/shared";
import { AlertaNaoEncontradoException } from "../../domain/errors/alertas.errors";
import type { RepositorioAlertasEstoquePort } from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";
import {
  exigirUbsDoMunicipio,
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

export class MarcarAlertaLidoUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Confirma leitura de um alerta aberto da UBS sem ocultá-lo.
   * @param ubsInformada - Cabeçalho x-unidade-id (opcional para usuário com 1 UBS).
   * @param alertaId - UUID do alerta.
   * @param contexto - Sessão autenticada.
   * @param agora - Instante de confirmação de leitura.
   * @returns Estado atualizado para LIDO.
   * @throws {AlertaNaoEncontradoException} Se o alerta não existir, já estiver resolvido ou pertencer a outra UBS.
   */
  async execute(
    ubsInformada: string | undefined,
    alertaId: string,
    contexto: ContextoUsuarioParametros,
    agora: Date = new Date(),
  ): Promise<MarcarAlertaLidoResponseDto> {
    const ubsId = resolverUbsAutorizada(ubsInformada, contexto, true);
    const ubs = exigirUbsDoMunicipio(
      await this.parametrosRepo.buscarUbs(ubsId),
      contexto,
    );
    const resultado = await this.alertasRepo.marcarLido(
      alertaId,
      ubs.id,
      contexto.usuarioId,
      agora,
    );
    if (!resultado) {
      throw new AlertaNaoEncontradoException();
    }
    return resultado;
  }
}
