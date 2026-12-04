import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, Max, Min } from "class-validator";
import {
  FAIXAS_PARAMETROS_UBS,
  JANELAS_CONSUMO_PERMITIDAS,
  MENSAGEM_JANELA_CONSUMO,
  mensagemFaixaParametro,
  type AtualizarParametrosOperacionaisComando,
  type JanelaConsumoPermitida,
} from "@farmaubs/shared";

const { limiarVencimentoDias, estoqueSegurancaDias, cafLeadTimeDays } =
  FAIXAS_PARAMETROS_UBS;

const MSG_LIMIAR = mensagemFaixaParametro("limiarVencimentoDias");
const MSG_SEGURANCA = mensagemFaixaParametro("estoqueSegurancaDias");
const MSG_CAF = mensagemFaixaParametro("cafLeadTimeDays");

/**
 * [RF027]: Corpo do PUT /alertas/parametros. Faixas e mensagens vêm do shared;
 * o domínio revalida os mesmos limites como rede de segurança.
 */
export class AtualizarParametrosOperacionaisDto implements AtualizarParametrosOperacionaisComando {
  @ApiProperty({
    minimum: limiarVencimentoDias.min,
    maximum: limiarVencimentoDias.max,
    example: 90,
    description: "Dias antes do vencimento para gerar alerta de validade",
  })
  @IsInt({ message: MSG_LIMIAR })
  @Min(limiarVencimentoDias.min, { message: MSG_LIMIAR })
  @Max(limiarVencimentoDias.max, { message: MSG_LIMIAR })
  limiarVencimentoDias: number;

  @ApiProperty({
    minimum: estoqueSegurancaDias.min,
    maximum: estoqueSegurancaDias.max,
    example: 7,
    description: "Dias de cobertura mantidos como margem de segurança",
  })
  @IsInt({ message: MSG_SEGURANCA })
  @Min(estoqueSegurancaDias.min, { message: MSG_SEGURANCA })
  @Max(estoqueSegurancaDias.max, { message: MSG_SEGURANCA })
  estoqueSegurancaDias: number;

  @ApiProperty({
    minimum: cafLeadTimeDays.min,
    maximum: cafLeadTimeDays.max,
    example: 15,
    description: "Tempo médio de entrega da CAF, em dias",
  })
  @IsInt({ message: MSG_CAF })
  @Min(cafLeadTimeDays.min, { message: MSG_CAF })
  @Max(cafLeadTimeDays.max, { message: MSG_CAF })
  cafLeadTimeDays: number;

  @ApiProperty({
    type: Number,
    enum: [...JANELAS_CONSUMO_PERMITIDAS],
    example: 90,
    description: "Janela, em dias, para o cálculo do consumo médio diário",
  })
  @IsIn([...JANELAS_CONSUMO_PERMITIDAS], { message: MENSAGEM_JANELA_CONSUMO })
  janelaConsumoDias: JanelaConsumoPermitida;

  @ApiProperty({ example: true })
  @IsBoolean({
    message: "notificarEmailVencimento deve ser verdadeiro ou falso",
  })
  notificarEmailVencimento: boolean;

  @ApiProperty({ example: true })
  @IsBoolean({ message: "notificarEmailRuptura deve ser verdadeiro ou falso" })
  notificarEmailRuptura: boolean;
}
