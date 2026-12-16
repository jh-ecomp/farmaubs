/** Tipos canônicos de alertas de estoque (RF022, RF023). */
export const TIPOS_ALERTA_ESTOQUE = [
  "VENCIMENTO_PROXIMO",
  "VENCIDO",
  "RISCO_RUPTURA",
  "ESTOQUE_ZERADO",
] as const;

export type TipoAlertaEstoque = (typeof TIPOS_ALERTA_ESTOQUE)[number];

/** Níveis de severidade de alertas de estoque. */
export const SEVERIDADES_ALERTA_ESTOQUE = ["ATENCAO", "CRITICO"] as const;

export type SeveridadeAlertaEstoque =
  (typeof SEVERIDADES_ALERTA_ESTOQUE)[number];

/** Ciclo de vida do alerta (sem DELETE físico). */
export const STATUS_ALERTA_ESTOQUE = ["ATIVO", "LIDO", "RESOLVIDO"] as const;

export type StatusAlertaEstoque = (typeof STATUS_ALERTA_ESTOQUE)[number];

/** Abas de filtro suportadas pela listagem de alertas. */
export const ABAS_ALERTA_FILTRO = ["VENCIMENTO", "RUPTURA", "TODOS"] as const;

export type AbaAlertaFiltro = (typeof ABAS_ALERTA_FILTRO)[number];

/** Tipos de evento gravados em outbox_events para o worker de alertas (AL-04). */
export type EventoOutboxAlertaTipo =
  | "ALERTA_CRITICO_DETECTADO"
  | "ALERTA_ATENCAO_DETECTADO";

export interface AlertaEstoqueItemDto {
  id: string;
  ubsId: string;
  produtoId: string;
  produtoNome: string;
  principioAtivo: string;
  apresentacao: string;
  unidadeMedida: string;
  loteId: string | null;
  numeroLote: string | null;
  fabricanteNome: string | null;
  tipoAlerta: TipoAlertaEstoque;
  severidade: SeveridadeAlertaEstoque;
  status: StatusAlertaEstoque;
  titulo: string;
  descricao: string;
  saldoAtual: number;
  consumoMedioDiario: number | null;
  coberturaDias: number | null;
  diasParaVencer: number | null;
  /** YYYY-MM-DD */
  dataValidade: string | null;
  lidoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ResumoAlertasUbsDto {
  totalAtivos: number;
  totalNaoLidos: number;
  totalCriticos: number;
  totalAtencao: number;
  porCategoria: {
    vencimentoCritico: number;
    vencimentoAtencao: number;
    rupturaCritica: number;
    rupturaAtencao: number;
  };
}

export interface ListarAlertasQueryDto {
  aba?: AbaAlertaFiltro;
  severidade?: SeveridadeAlertaEstoque;
  apenasNaoLidos?: boolean;
  busca?: string;
  pagina?: number;
  limite?: number;
}

export interface ListarAlertasPaginadoDto {
  itens: AlertaEstoqueItemDto[];
  total: number;
  pagina: number;
  limite: number;
  totalPaginas: number;
}

export interface MarcarAlertaLidoResponseDto {
  id: string;
  status: "LIDO";
  lidoEm: string;
  lidoPorId: string;
}

export interface MarcarTodosAlertasLidosResponseDto {
  atualizados: number;
  lidoEm: string;
}

/** Contrato do payload gravado em outbox_events (AL-04 seção 3). */
export interface PayloadEventoAlertaOutbox {
  alertaId: string;
  municipioId: string;
  ubsId: string;
  ubsNome: string;
  tipoAlerta: TipoAlertaEstoque;
  severidade: SeveridadeAlertaEstoque;
  produtoNome: string;
  apresentacao: string;
  numeroLote: string | null;
  dataValidade: string | null;
  diasParaVencer: number | null;
  saldoAtual: number;
  coberturaDias: number | null;
  pontoPedidoDias: number | null;
  detectadoEm: string;
}

export interface DestinatarioAlertaEmail {
  nome: string;
  email: string;
}

/** Contrato do payload de notificação por e-mail de alerta sanitário (AL-04 seção 3). */
export interface NotificacaoAlertaEmailDto {
  destinatarios: DestinatarioAlertaEmail[];
  ubsNome: string;
  assunto: string;
  corpoTexto: string;
  corpoHtml: string;
}

export interface ResultadoAvaliacaoVencimento {
  tipoAlerta: "VENCIDO" | "VENCIMENTO_PROXIMO";
  severidade: SeveridadeAlertaEstoque;
}

export interface ResultadoAvaliacaoRuptura {
  tipoAlerta: "ESTOQUE_ZERADO" | "RISCO_RUPTURA";
  severidade: SeveridadeAlertaEstoque;
  coberturaDias: number;
  consumoMedioDiario: number;
}
