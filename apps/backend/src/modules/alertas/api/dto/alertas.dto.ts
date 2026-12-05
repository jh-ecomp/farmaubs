import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import {
  ABAS_ALERTA_FILTRO,
  SEVERIDADES_ALERTA_ESTOQUE,
  STATUS_ALERTA_ESTOQUE,
  TIPOS_ALERTA_ESTOQUE,
  type AbaAlertaFiltro,
  type AlertaEstoqueItemDto,
  type ListarAlertasPaginadoDto,
  type ListarAlertasQueryDto,
  type MarcarAlertaLidoResponseDto,
  type MarcarTodosAlertasLidosResponseDto,
  type ResumoAlertasUbsDto,
  type SeveridadeAlertaEstoque,
  type StatusAlertaEstoque,
  type TipoAlertaEstoque,
} from "@farmaubs/shared";

/** [AL-03]: Parâmetros de query do GET /alertas. */
export class ListarAlertasQueryApiDto implements ListarAlertasQueryDto {
  @ApiPropertyOptional({ enum: ABAS_ALERTA_FILTRO, default: "TODOS" })
  @IsOptional()
  @IsIn(ABAS_ALERTA_FILTRO, {
    message: "aba deve ser VENCIMENTO, RUPTURA ou TODOS",
  })
  aba?: AbaAlertaFiltro;

  @ApiPropertyOptional({ enum: SEVERIDADES_ALERTA_ESTOQUE })
  @IsOptional()
  @IsIn(SEVERIDADES_ALERTA_ESTOQUE, {
    message: "severidade deve ser ATENCAO ou CRITICO",
  })
  severidade?: SeveridadeAlertaEstoque;

  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === "true" || value === true) return true;
    if (value === "false" || value === false) return false;
    return value;
  })
  @IsBoolean({ message: "apenasNaoLidos deve ser verdadeiro ou falso" })
  apenasNaoLidos?: boolean;

  @ApiPropertyOptional({
    description: "Busca parcial por nome do medicamento ou número do lote.",
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  busca?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "pagina deve ser um número inteiro positivo" })
  @Min(1, { message: "pagina deve ser maior ou igual a 1" })
  pagina?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "limite deve ser um número inteiro entre 1 e 100" })
  @Min(1, { message: "limite deve ser maior ou igual a 1" })
  @Max(100, { message: "limite deve ser menor ou igual a 100" })
  limite?: number;
}

export class ResumoCategoriasAlertasResponseDto {
  @ApiProperty({ example: 2 })
  vencimentoCritico: number;

  @ApiProperty({ example: 1 })
  vencimentoAtencao: number;

  @ApiProperty({ example: 1 })
  rupturaCritica: number;

  @ApiProperty({ example: 3 })
  rupturaAtencao: number;
}

export class ResumoAlertasUbsResponseDto implements ResumoAlertasUbsDto {
  @ApiProperty({ example: 7 })
  totalAtivos: number;

  @ApiProperty({ example: 4 })
  totalNaoLidos: number;

  @ApiProperty({ example: 3 })
  totalCriticos: number;

  @ApiProperty({ example: 4 })
  totalAtencao: number;

  @ApiProperty({ type: ResumoCategoriasAlertasResponseDto })
  porCategoria: ResumoCategoriasAlertasResponseDto;
}

export class AlertaEstoqueItemResponseDto implements AlertaEstoqueItemDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  ubsId: string;

  @ApiProperty({ format: "uuid" })
  produtoId: string;

  @ApiProperty()
  produtoNome: string;

  @ApiProperty()
  principioAtivo: string;

  @ApiProperty()
  apresentacao: string;

  @ApiProperty()
  unidadeMedida: string;

  @ApiProperty({ format: "uuid", nullable: true })
  loteId: string | null;

  @ApiProperty({ type: String, nullable: true })
  numeroLote: string | null;

  @ApiProperty({ type: String, nullable: true })
  fabricanteNome: string | null;

  @ApiProperty({ enum: TIPOS_ALERTA_ESTOQUE })
  tipoAlerta: TipoAlertaEstoque;

  @ApiProperty({ enum: SEVERIDADES_ALERTA_ESTOQUE })
  severidade: SeveridadeAlertaEstoque;

  @ApiProperty({ enum: STATUS_ALERTA_ESTOQUE })
  status: StatusAlertaEstoque;

  @ApiProperty()
  titulo: string;

  @ApiProperty()
  descricao: string;

  @ApiProperty()
  saldoAtual: number;

  @ApiProperty({ type: Number, nullable: true })
  consumoMedioDiario: number | null;

  @ApiProperty({ type: Number, nullable: true })
  coberturaDias: number | null;

  @ApiProperty({ type: Number, nullable: true })
  diasParaVencer: number | null;

  @ApiProperty({ type: String, nullable: true })
  dataValidade: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  lidoEm: string | null;

  @ApiProperty({ format: "date-time" })
  criadoEm: string;

  @ApiProperty({ format: "date-time" })
  atualizadoEm: string;
}

export class ListarAlertasPaginadoResponseDto implements ListarAlertasPaginadoDto {
  @ApiProperty({ type: [AlertaEstoqueItemResponseDto] })
  itens: AlertaEstoqueItemResponseDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  pagina: number;

  @ApiProperty()
  limite: number;

  @ApiProperty()
  totalPaginas: number;
}

export class MarcarAlertaLidoResponseApiDto implements MarcarAlertaLidoResponseDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: ["LIDO"] })
  status: "LIDO";

  @ApiProperty({ format: "date-time" })
  lidoEm: string;

  @ApiProperty({ format: "uuid" })
  lidoPorId: string;
}

export class MarcarTodosAlertasLidosResponseApiDto implements MarcarTodosAlertasLidosResponseDto {
  @ApiProperty()
  atualizados: number;

  @ApiProperty({ format: "date-time" })
  lidoEm: string;
}
