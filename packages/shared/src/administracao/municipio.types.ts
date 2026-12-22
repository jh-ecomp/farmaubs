export const UFS_BRASIL = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export type UfBrasil = (typeof UFS_BRASIL)[number];

export interface MunicipioDto {
  id: string;
  nome: string;
  uf: string;
  ibgeCode: string;
  ativo?: boolean;
}

export interface CriarMunicipioDto {
  nome: string;
  uf: string;
  ibgeCode: string;
}

export interface AtualizarMunicipioDto {
  nome?: string;
  uf?: string;
  ibgeCode?: string;
}

export interface AlterarStatusMunicipioDto {
  ativo: boolean;
}
