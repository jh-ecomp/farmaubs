import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { Transform } from "class-transformer";
import {
  UFS_BRASIL,
  type AlterarStatusMunicipioDto,
  type AtualizarMunicipioDto,
  type CriarMunicipioDto,
} from "@farmaubs/shared";

export class CreateMunicipioRequestDto implements CriarMunicipioDto {
  @ApiProperty({
    description: "Nome oficial do município",
    example: "Teresina",
    minLength: 3,
    maxLength: 150,
  })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O nome do município deve ser um texto válido." })
  @IsNotEmpty({ message: "O nome do município é obrigatório." })
  @MinLength(3, {
    message: "O nome do município deve ter no mínimo 3 caracteres.",
  })
  @MaxLength(150, {
    message: "O nome do município deve ter no máximo 150 caracteres.",
  })
  nome!: string;

  @ApiProperty({
    description: "Sigla da Unidade Federativa (2 letras maiúsculas)",
    example: "PI",
    enum: UFS_BRASIL,
  })
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: "A UF deve ser um texto válido." })
  @IsIn(UFS_BRASIL, {
    message:
      "A UF informada é inválida. Utilize uma sigla de estado brasileiro válida.",
  })
  uf!: string;

  @ApiProperty({
    description: "Código IBGE de 7 dígitos numéricos",
    example: "2211001",
  })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O código IBGE deve ser um texto válido." })
  @Matches(/^\d{7}$/, {
    message: "O código IBGE deve conter exatamente 7 dígitos numéricos.",
  })
  ibgeCode!: string;
}

export class UpdateMunicipioRequestDto implements AtualizarMunicipioDto {
  @ApiPropertyOptional({
    description: "Nome oficial do município",
    example: "Parnaíba",
    minLength: 3,
    maxLength: 150,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O nome do município deve ser um texto válido." })
  @MinLength(3, {
    message: "O nome do município deve ter no mínimo 3 caracteres.",
  })
  @MaxLength(150, {
    message: "O nome do município deve ter no máximo 150 caracteres.",
  })
  nome?: string;

  @ApiPropertyOptional({
    description: "Sigla da Unidade Federativa (2 letras maiúsculas)",
    example: "PI",
    enum: UFS_BRASIL,
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: "A UF deve ser um texto válido." })
  @IsIn(UFS_BRASIL, {
    message:
      "A UF informada é inválida. Utilize uma sigla de estado brasileiro válida.",
  })
  uf?: string;

  @ApiPropertyOptional({
    description: "Código IBGE de 7 dígitos numéricos",
    example: "2207702",
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "O código IBGE deve ser um texto válido." })
  @Matches(/^\d{7}$/, {
    message: "O código IBGE deve conter exatamente 7 dígitos numéricos.",
  })
  ibgeCode?: string;
}

export class ToggleStatusRequestDto implements AlterarStatusMunicipioDto {
  @ApiProperty({
    description: "Define se o registro deve ficar ativo (true) ou inativo (false)",
    example: false,
  })
  @IsBoolean({ message: "O campo 'ativo' deve ser um valor booleano." })
  ativo!: boolean;
}
