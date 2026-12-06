export interface InventarioCicloAtivoDTO {
  id: string;
  numeroCiclo: string;
  status: "EM_ANDAMENTO";
  iniciadoEm: string;
  abertoPorNome: string;
  totalItens: number;
  itensConferidos: number;
  percentualConcluido: number;
  totalDivergencias: number;
}

export interface InventarioHistoricoItemDTO {
  id: string;
  numeroCiclo: string;
  numeroAta: string;
  homologadoEm: string;
  farmaceuticoNome: string;
  totalSobras: number;
  totalFaltas: number;
}
