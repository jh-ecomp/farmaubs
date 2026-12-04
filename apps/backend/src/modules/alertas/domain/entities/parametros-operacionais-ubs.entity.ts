import {
  calcularPontoPedidoDias,
  FAIXAS_PARAMETROS_UBS,
  PADROES_PARAMETROS_UBS,
  validarParametrosOperacionais,
  type AtualizarParametrosOperacionaisComando,
} from "@farmaubs/shared";
import { ParametrosInvalidosException } from "../errors/parametros-operacionais.errors";

export type ValoresParametrosOperacionais =
  AtualizarParametrosOperacionaisComando;

/**
 * [RF027]: Parâmetros operacionais de uma UBS, sempre dentro das faixas sanitárias.
 */
export class ParametrosOperacionaisUbs {
  private constructor(readonly valores: ValoresParametrosOperacionais) {}

  /**
   * [RF027]: Cria os parâmetros validando todas as faixas.
   * @param entrada - Valores informados.
   * @returns Entidade válida, contendo apenas os campos conhecidos.
   * @throws {ParametrosInvalidosException} Algum valor fora da faixa permitida.
   */
  static criar(
    entrada: ValoresParametrosOperacionais,
  ): ParametrosOperacionaisUbs {
    const erros = validarParametrosOperacionais(entrada);
    if (erros.length > 0) {
      throw new ParametrosInvalidosException(erros);
    }
    return new ParametrosOperacionaisUbs({
      limiarVencimentoDias: entrada.limiarVencimentoDias,
      estoqueSegurancaDias: entrada.estoqueSegurancaDias,
      cafLeadTimeDays: entrada.cafLeadTimeDays,
      janelaConsumoDias: entrada.janelaConsumoDias,
      notificarEmailVencimento: entrada.notificarEmailVencimento,
      notificarEmailRuptura: entrada.notificarEmailRuptura,
    });
  }

  /**
   * [RF026 / RF027]: Padrões para UBS sem linha; o CAF vem da UBS, limitado à faixa (igual ao backfill).
   * @param cafLeadTimeDaysUbs - Valor atual de unidades_saude.caf_lead_time_days.
   * @returns Entidade com os valores padrão.
   */
  static padrao(cafLeadTimeDaysUbs: number): ParametrosOperacionaisUbs {
    const { min, max } = FAIXAS_PARAMETROS_UBS.cafLeadTimeDays;
    return ParametrosOperacionaisUbs.criar({
      ...PADROES_PARAMETROS_UBS,
      cafLeadTimeDays: Math.min(Math.max(cafLeadTimeDaysUbs, min), max),
    });
  }

  /** [RF027]: Ponto de pedido em dias (CAF + segurança). */
  get pontoPedidoDias(): number {
    return calcularPontoPedidoDias(
      this.valores.cafLeadTimeDays,
      this.valores.estoqueSegurancaDias,
    );
  }
}
