import type {
  AbaAlertaFiltro,
  AlertaEstoqueItemDto,
  EventoOutboxAlertaTipo,
  ListarAlertasPaginadoDto,
  MarcarAlertaLidoResponseDto,
  MarcarTodosAlertasLidosResponseDto,
  PayloadEventoAlertaOutbox,
  ResumoAlertasUbsDto,
  SeveridadeAlertaEstoque,
  StatusAlertaEstoque,
  TipoAlertaEstoque,
} from "@farmaubs/shared";

export const REPOSITORIO_ALERTAS_ESTOQUE_PORT = Symbol(
  "REPOSITORIO_ALERTAS_ESTOQUE_PORT",
);

export interface LoteParaAvaliacaoAlerta {
  loteId: string;
  produtoId: string;
  produtoNome: string;
  principioAtivo: string;
  apresentacao: string;
  unidadeMedida: string;
  numeroLote: string;
  /** YYYY-MM-DD */
  dataValidade: string;
  saldoAtual: number;
}

export interface ConsumoProdutoParaAlerta {
  produtoId: string;
  produtoNome: string;
  principioAtivo: string;
  apresentacao: string;
  unidadeMedida: string;
  saldoValido: number;
  totalDispensado: number;
}

export interface AlertaAtivoExistente {
  id: string;
  tipoAlerta: TipoAlertaEstoque;
  produtoId: string;
  loteId: string | null;
  severidade: SeveridadeAlertaEstoque;
  status: StatusAlertaEstoque;
}

export interface ContextoAvaliacaoEstoqueUbs {
  lotesComSaldo: LoteParaAvaliacaoAlerta[];
  produtosHistorico: ConsumoProdutoParaAlerta[];
  alertasAbertosAtuais: AlertaAtivoExistente[];
}

export interface UpsertAlertaParams {
  municipioId: string;
  ubsId: string;
  produtoId: string;
  loteId: string | null;
  tipoAlerta: TipoAlertaEstoque;
  severidade: SeveridadeAlertaEstoque;
  titulo: string;
  descricao: string;
  saldoAtual: number;
  consumoMedioDiario: number | null;
  coberturaDias: number | null;
  diasParaVencer: number | null;
  dataValidade: string | null;
}

export interface UpsertAlertaResultado {
  alertaId: string;
  criado: boolean;
  severidadeAnterior: SeveridadeAlertaEstoque | null;
}

export interface RegistrarOutboxAlertaParams {
  municipioId: string;
  ubsId: string;
  aggregateId: string;
  eventType: EventoOutboxAlertaTipo;
  idempotencyKey: string;
  payload: PayloadEventoAlertaOutbox;
}

export interface FiltrosListarAlertas {
  aba: AbaAlertaFiltro;
  severidade?: SeveridadeAlertaEstoque;
  apenasNaoLidos: boolean;
  busca?: string;
  pagina: number;
  limite: number;
}

export type AlertaEstoqueListagem = AlertaEstoqueItemDto;

export interface RepositorioAlertasEstoquePort {
  carregarContextoAvaliacao(
    ubsId: string,
    hoje: string,
    janelaConsumoDias: number,
  ): Promise<ContextoAvaliacaoEstoqueUbs>;
  upsertAlerta(params: UpsertAlertaParams): Promise<UpsertAlertaResultado>;
  resolverAlertas(
    ids: string[],
    motivo: string,
    resolvidoEm: Date,
  ): Promise<number>;
  registrarEventoOutbox(params: RegistrarOutboxAlertaParams): Promise<void>;
  obterResumo(ubsId: string): Promise<ResumoAlertasUbsDto>;
  listarPaginado(
    ubsId: string,
    filtros: FiltrosListarAlertas,
  ): Promise<ListarAlertasPaginadoDto>;
  marcarLido(
    alertaId: string,
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarAlertaLidoResponseDto | null>;
  marcarTodosLidos(
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarTodosAlertasLidosResponseDto>;
}
