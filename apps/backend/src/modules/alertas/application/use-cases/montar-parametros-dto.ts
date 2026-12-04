import type { ParametrosOperacionaisUbsDto } from "@farmaubs/shared";
import { ParametrosOperacionaisUbs } from "../../domain/entities/parametros-operacionais-ubs.entity";
import type {
  RegistroParametrosUbs,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";

/**
 * [RF027]: Converte a UBS e sua linha de parâmetros (ou os padrões) no contrato da API.
 * @param ubs - UBS autorizada.
 * @param registro - Linha gravada, ou null quando a UBS ainda não tem parâmetros.
 * @returns DTO com o ponto de pedido calculado.
 */
export function montarParametrosDto(
  ubs: UbsOperacional,
  registro: RegistroParametrosUbs | null,
): ParametrosOperacionaisUbsDto {
  const parametros = registro
    ? ParametrosOperacionaisUbs.criar(registro.valores)
    : ParametrosOperacionaisUbs.padrao(ubs.cafLeadTimeDays);

  return {
    ...parametros.valores,
    ubsId: ubs.id,
    ubsNome: ubs.nome,
    pontoPedidoDias: parametros.pontoPedidoDias,
    atualizadoEm: registro?.atualizadoEm.toISOString() ?? null,
    atualizadoPorNome: registro?.atualizadoPorNome ?? null,
  };
}
