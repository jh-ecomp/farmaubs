import type { UnidadeSaudeDto } from "@farmaubs/shared";

export const REPOSITORIO_UNIDADE_SAUDE_PORT = Symbol(
  "REPOSITORIO_UNIDADE_SAUDE_PORT",
);

export interface CriarUnidadeSaudeRepositorioInput {
  municipioId: string;
  nome: string;
  endereco?: string | null;
  responsavelTecnico?: string | null;
  cafLeadTimeDays: number;
}

export interface AtualizarUnidadeSaudeRepositorioInput {
  municipioId?: string;
  nome?: string;
  endereco?: string | null;
  responsavelTecnico?: string | null;
  cafLeadTimeDays?: number;
}

export interface RepositorioUnidadeSaudePort {
  buscarPorMunicipio(
    municipioId: string,
    incluirInativos?: boolean,
  ): Promise<UnidadeSaudeDto[]>;
  buscarPorId(id: string): Promise<UnidadeSaudeDto | null>;
  criar(dados: CriarUnidadeSaudeRepositorioInput): Promise<UnidadeSaudeDto>;
  atualizar(
    id: string,
    dados: AtualizarUnidadeSaudeRepositorioInput,
  ): Promise<UnidadeSaudeDto | null>;
  atualizarStatus(id: string, ativo: boolean): Promise<UnidadeSaudeDto | null>;
}
