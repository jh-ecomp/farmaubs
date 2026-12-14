/** Janelas de consumo (em dias) aceitas para o cálculo do consumo médio diário (RF027). */
export type JanelaConsumoPermitida = 30 | 60 | 90 | 180 | 365;

export interface AtualizarParametrosOperacionaisComando {
  limiarVencimentoDias: number;
  estoqueSegurancaDias: number;
  cafLeadTimeDays: number;
  janelaConsumoDias: JanelaConsumoPermitida;
  notificarEmailVencimento: boolean;
  notificarEmailRuptura: boolean;
}

export interface ParametrosOperacionaisUbsDto extends AtualizarParametrosOperacionaisComando {
  ubsId: string;
  ubsNome: string;
  /** cafLeadTimeDays + estoqueSegurancaDias */
  pontoPedidoDias: number;
  /** ISO 8601; null enquanto a UBS não tiver parâmetros gravados. */
  atualizadoEm: string | null;
  atualizadoPorNome: string | null;
}

export interface ResumoRecalculoAlertasDto {
  alertasAbertos: number;
  alertasResolvidos: number;
  totalAtivos: number;
}

export interface AtualizarParametrosResultadoDto {
  parametros: ParametrosOperacionaisUbsDto;
  resumoRecalculo: ResumoRecalculoAlertasDto;
}
