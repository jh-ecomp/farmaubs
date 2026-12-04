import { ApiProperty } from "@nestjs/swagger";
import {
  FAIXAS_PARAMETROS_UBS,
  JANELAS_CONSUMO_PERMITIDAS,
  type AtualizarParametrosResultadoDto,
  type JanelaConsumoPermitida,
  type ParametrosOperacionaisUbsDto,
  type ResumoRecalculoAlertasDto,
} from "@farmaubs/shared";

/** [RF027]: Resposta do GET /alertas/parametros (documentação Swagger). */
export class ParametrosOperacionaisUbsResponseDto implements ParametrosOperacionaisUbsDto {
  @ApiProperty({ format: "uuid" })
  ubsId: string;

  @ApiProperty({ example: "UBS Centro" })
  ubsNome: string;

  @ApiProperty({
    minimum: FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.min,
    maximum: FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.max,
    example: 90,
  })
  limiarVencimentoDias: number;

  @ApiProperty({
    minimum: FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.min,
    maximum: FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.max,
    example: 7,
  })
  estoqueSegurancaDias: number;

  @ApiProperty({
    minimum: FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.min,
    maximum: FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.max,
    example: 15,
  })
  cafLeadTimeDays: number;

  @ApiProperty({
    type: Number,
    enum: [...JANELAS_CONSUMO_PERMITIDAS],
    example: 90,
  })
  janelaConsumoDias: JanelaConsumoPermitida;

  @ApiProperty({ example: true })
  notificarEmailVencimento: boolean;

  @ApiProperty({ example: true })
  notificarEmailRuptura: boolean;

  @ApiProperty({
    example: 22,
    description: "cafLeadTimeDays + estoqueSegurancaDias",
  })
  pontoPedidoDias: number;

  @ApiProperty({
    type: String,
    format: "date-time",
    nullable: true,
    description: "Nulo enquanto a UBS não tiver parâmetros gravados",
  })
  atualizadoEm: string | null;

  @ApiProperty({ type: String, nullable: true })
  atualizadoPorNome: string | null;
}

/** [RF027]: Resumo do recálculo de alertas acionado pelo PUT. */
export class ResumoRecalculoAlertasResponseDto implements ResumoRecalculoAlertasDto {
  @ApiProperty({ example: 0 })
  alertasAbertos: number;

  @ApiProperty({ example: 0 })
  alertasResolvidos: number;

  @ApiProperty({ example: 0 })
  totalAtivos: number;
}

/** [RF027]: Resposta do PUT /alertas/parametros. */
export class AtualizarParametrosResultadoResponseDto implements AtualizarParametrosResultadoDto {
  @ApiProperty({ type: ParametrosOperacionaisUbsResponseDto })
  parametros: ParametrosOperacionaisUbsResponseDto;

  @ApiProperty({ type: ResumoRecalculoAlertasResponseDto })
  resumoRecalculo: ResumoRecalculoAlertasResponseDto;
}
