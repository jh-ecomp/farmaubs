export interface UnidadeSaudeDto {
  id: string;
  municipioId: string;
  nome: string;
  endereco: string;
  responsavelTecnico?: string | null;
  cafLeadTimeDays: number;
  ativo?: boolean;
}

export interface CriarUnidadeSaudeDto {
  municipioId: string;
  nome: string;
  endereco?: string;
  responsavelTecnico?: string;
  cafLeadTimeDays?: number;
}

export interface AtualizarUnidadeSaudeDto {
  municipioId?: string;
  nome?: string;
  endereco?: string | null;
  responsavelTecnico?: string | null;
  cafLeadTimeDays?: number;
}

export interface AlterarStatusUnidadeSaudeDto {
  ativo: boolean;
}
