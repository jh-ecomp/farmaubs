import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Transform } from "class-transformer";
import type {
  AtualizarUnidadeSaudeDto,
  CriarUnidadeSaudeDto,
} from "@farmaubs/shared";

export class CreateUnidadeSaudeRequestDto implements CriarUnidadeSaudeDto {
  @ApiProperty({
    description: "Identificador (UUID) do município ativo",
    example: "01a06db9-c4af-7944-8ec5-c9b9443b054e",
  })
  @IsUUID("all", {
    message: "O identificador do município deve ser um UUID válido.",
  })
  municipioId!: string;

  @ApiProperty({
    description: "Nome da Unidade Básica de Saúde",
    example: "UBS Centro",
    minLength: 3,
    maxLength: 150,
  })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O nome da unidade de saúde deve ser um texto válido." })
  @IsNotEmpty({ message: "O nome da unidade de saúde é obrigatório." })
  @MinLength(3, {
    message: "O nome da unidade de saúde deve ter no mínimo 3 caracteres.",
  })
  @MaxLength(150, {
    message: "O nome da unidade de saúde deve ter no máximo 150 caracteres.",
  })
  nome!: string;

  @ApiPropertyOptional({
    description: "Endereço físico da UBS",
    example: "Rua Principal, 100 - Centro",
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O endereço deve ser um texto válido." })
  @MaxLength(300, {
    message: "O endereço deve ter no máximo 300 caracteres.",
  })
  endereco?: string;

  @ApiPropertyOptional({
    description: "Nome do farmacêutico ou responsável técnico da UBS",
    example: "Dra. Maria Santos",
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O responsável técnico deve ser um texto válido." })
  @MaxLength(150, {
    message: "O responsável técnico deve ter no máximo 150 caracteres.",
  })
  responsavelTecnico?: string;

  @ApiPropertyOptional({
    description: "Tempo médio de entrega da CAF em dias (padrão 15)",
    example: 15,
    minimum: 1,
    maximum: 365,
  })
  @IsOptional()
  @IsInt({
    message: "O tempo médio de entrega da CAF deve ser um número inteiro.",
  })
  @Min(1, {
    message: "O tempo médio de entrega da CAF deve ser de no mínimo 1 dia.",
  })
  @Max(365, {
    message: "O tempo médio de entrega da CAF deve ser de no máximo 365 dias.",
  })
  cafLeadTimeDays?: number;
}

export class UpdateUnidadeSaudeRequestDto implements AtualizarUnidadeSaudeDto {
  @ApiPropertyOptional({
    description: "Identificador (UUID) do município ativo",
    example: "01a06db9-c4af-7944-8ec5-c9b9443b054e",
  })
  @IsOptional()
  @IsUUID("all", {
    message: "O identificador do município deve ser um UUID válido.",
  })
  municipioId?: string;

  @ApiPropertyOptional({
    description: "Nome da Unidade Básica de Saúde",
    example: "UBS Centro",
    minLength: 3,
    maxLength: 150,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O nome da unidade de saúde deve ser um texto válido." })
  @MinLength(3, {
    message: "O nome da unidade de saúde deve ter no mínimo 3 caracteres.",
  })
  @MaxLength(150, {
    message: "O nome da unidade de saúde deve ter no máximo 150 caracteres.",
  })
  nome?: string;

  @ApiPropertyOptional({
    description: "Endereço físico da UBS",
    example: "Rua Principal, 100 - Centro",
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O endereço deve ser um texto válido." })
  @MaxLength(300, {
    message: "O endereço deve ter no máximo 300 caracteres.",
  })
  endereco?: string | null;

  @ApiPropertyOptional({
    description: "Nome do farmacêutico ou responsável técnico da UBS",
    example: "Dra. Maria Santos",
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O responsável técnico deve ser um texto válido." })
  @MaxLength(150, {
    message: "O responsável técnico deve ter no máximo 150 caracteres.",
  })
  responsavelTecnico?: string | null;

  @ApiPropertyOptional({
    description: "Tempo médio de entrega da CAF em dias",
    example: 20,
    minimum: 1,
    maximum: 365,
  })
  @IsOptional()
  @IsInt({
    message: "O tempo médio de entrega da CAF deve ser um número inteiro.",
  })
  @Min(1, {
    message: "O tempo médio de entrega da CAF deve ser de no mínimo 1 dia.",
  })
  @Max(365, {
    message: "O tempo médio de entrega da CAF deve ser de no máximo 365 dias.",
  })
  cafLeadTimeDays?: number;
}
