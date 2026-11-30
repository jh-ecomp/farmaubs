export type StatusCicloInventario = "EM_ANDAMENTO" | "HOMOLOGADO" | "CANCELADO";

export interface IniciarCicloInputDto {
  observacoesAbertura?: string;
  ubsId?: string;
}

export interface CancelarCicloInputDto {
  motivoCancelamento: string;
}

export interface ResponsavelCicloDto {
  id: string;
  nome: string;
}

export interface CicloAtivoResponseDto {
  id: string;
  ubsId: string;
  numeroCiclo: string;
  status: "EM_ANDAMENTO";
  iniciadoEm: string;
  observacoesAbertura: string | null;
  abertoPor: ResponsavelCicloDto;
  totalItens: number;
  itensConferidos: number;
  percentualConcluido: number;
  totalDivergencias: number;
}

export interface ConsultarCicloAtivoResponseDto {
  cicloAtivo: CicloAtivoResponseDto | null;
}

export interface CicloHistoricoItemDto {
  id: string;
  ubsId: string;
  numeroCiclo: string;
  status: StatusCicloInventario;
  iniciadoEm: string;
  homologadoEm: string | null;
  observacoesAbertura: string | null;
  motivoCancelamento: string | null;
  abertoPor: ResponsavelCicloDto;
  homologadoPor: ResponsavelCicloDto | null;
  totalItens: number;
  itensConferidos: number;
  percentualConcluido: number;
  totalDivergencias: number;
}

export interface HistoricoCiclosResponseDto {
  items: CicloHistoricoItemDto[];
  total: number;
  page: number;
  limit: number;
}

/** Calcula o percentual concluído (0..100) com 2 casas decimais. */
export function calcularProgressoInventario(
  totalItens: number,
  itensConferidos: number,
): number {
  if (totalItens <= 0 || itensConferidos <= 0) return 0;
  const clamped = Math.min(itensConferidos, totalItens);
  return Math.round((clamped / totalItens) * 10000) / 100;
}
