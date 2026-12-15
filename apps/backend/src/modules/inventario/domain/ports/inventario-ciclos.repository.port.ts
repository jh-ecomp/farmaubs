import type {
  CicloAtivoResponseDto,
  CicloHistoricoItemDto,
  HistoricoCiclosResponseDto,
} from "@farmaubs/shared";

export const REPOSITORIO_INVENTARIO_CICLOS_PORT = Symbol(
  "REPOSITORIO_INVENTARIO_CICLOS_PORT",
);

export interface IniciarCicloParams {
  municipioId: string;
  ubsId: string;
  abertoPorId: string;
  observacoesAbertura?: string | null;
}

export interface ListarHistoricoCiclosParams {
  ubsId: string;
  page: number;
  limit: number;
}

export interface CancelarCicloParams {
  cicloId: string;
  unidadeIds: string[];
  motivoCancelamento: string;
}

export interface RepositorioInventarioCiclosPort {
  iniciarCicloComSnapshot(
    params: IniciarCicloParams,
  ): Promise<CicloAtivoResponseDto>;
  buscarAtivoPorUbs(ubsId: string): Promise<CicloAtivoResponseDto | null>;
  listarHistoricoPorUbs(
    params: ListarHistoricoCiclosParams,
  ): Promise<HistoricoCiclosResponseDto>;
  cancelarCiclo(params: CancelarCicloParams): Promise<CicloHistoricoItemDto>;
}
