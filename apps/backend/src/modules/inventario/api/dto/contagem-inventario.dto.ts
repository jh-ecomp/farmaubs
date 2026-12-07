import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import {
  MOTIVOS_DIVERGENCIA_INVENTARIO,
  type FiltroMapaDivergencias,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";

const FILTROS_MAPA: readonly FiltroMapaDivergencias[] = [
  "TODOS",
  "CONFORMES",
  "DIVERGENTES",
  "PENDENTE_JUSTIFICATIVA",
];

export class RegistrarContagemItemDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0, { message: "A quantidade física deve ser maior ou igual a zero" })
  quantidadeFisica!: number;

  @ApiPropertyOptional({ enum: MOTIVOS_DIVERGENCIA_INVENTARIO })
  @IsOptional()
  @IsIn(MOTIVOS_DIVERGENCIA_INVENTARIO)
  motivoDivergencia?: MotivoDivergenciaInventario;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  justificativaDivergencia?: string;
}

export class ItemContagemLoteDto extends RegistrarContagemItemDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  itemId!: string;
}

export class SincronizarContagensLoteDto {
  @ApiProperty({ type: [ItemContagemLoteDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemContagemLoteDto)
  itens!: ItemContagemLoteDto[];
}

export class ConsultarDivergenciasQueryDto {
  @ApiPropertyOptional({ enum: FILTROS_MAPA, default: "TODOS" })
  @IsOptional()
  @IsIn(FILTROS_MAPA)
  filtro?: FiltroMapaDivergencias;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  busca?: string;
}
