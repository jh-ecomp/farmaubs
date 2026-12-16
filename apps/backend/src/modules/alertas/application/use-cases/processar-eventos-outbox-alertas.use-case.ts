import type {
  NotificacaoAlertaEmailDto,
  PayloadEventoAlertaOutbox,
  TipoAlertaEstoque,
} from "@farmaubs/shared";
import type { AlertasDiarioLoggerPort } from "../../domain/ports/alertas-diario-logger.port";
import type { NotificadorEmailAlertaPort } from "../../domain/ports/notificador-email-alerta.port";
import type {
  EventoOutboxAlerta,
  OutboxAlertasRepositoryPort,
  PreferenciasEmailUbs,
} from "../../domain/ports/outbox-alertas.repository.port";

export const MAX_TENTATIVAS_OUTBOX = 5;
export const BACKOFF_BASE_SEGUNDOS = 30;
export const DEFAULT_OUTBOX_LEASE_SEGUNDOS = 120;
export const DEFAULT_OUTBOX_LOTE_LIMITE = 20;

export interface ConfigProcessarOutboxAlertas {
  frontendUrl?: string;
  loteLimite?: number;
  leaseSegundos?: number;
}

export interface ResumoProcessamentoOutbox {
  reservados: number;
  enviados: number;
  ignoradosPreferencia: number;
  semDestinatario: number;
  falhasTemporarias: number;
  falhasDefinitivas: number;
}

const TIPOS_VENCIMENTO = new Set<TipoAlertaEstoque>([
  "VENCIMENTO_PROXIMO",
  "VENCIDO",
]);

/**
 * [AL-04 / NF003]: Escapa caracteres especiais HTML para evitar injeção no template de e-mail.
 * @param valor - Texto livre vindo de dados da UBS ou medicamento.
 * @returns Texto seguro para interpolação em HTML.
 */
function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * [AL-04 / NF003]: Traduz o código do tipo de alerta para rótulo legível em português.
 * @param tipo - Código do tipo de alerta de estoque.
 * @returns Rótulo amigável para assunto e corpo do e-mail.
 */
function rotuloTipoAlerta(tipo: TipoAlertaEstoque): string {
  switch (tipo) {
    case "VENCIDO":
      return "Medicamento vencido";
    case "VENCIMENTO_PROXIMO":
      return "Vencimento próximo";
    case "ESTOQUE_ZERADO":
      return "Estoque zerado";
    case "RISCO_RUPTURA":
      return "Risco de ruptura de estoque";
  }
}

/**
 * [AL-04 / NF003]: Converte data ISO (AAAA-MM-DD) para formato brasileiro (DD/MM/AAAA).
 * @param dataIso - Data ISO opcional.
 * @returns Data formatada em pt-BR ou "Não informada" quando nula.
 */
function formatarDataPtBr(dataIso: string | null): string {
  if (!dataIso) return "Não informada";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataIso);
  if (!match) return dataIso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * [AL-04 / ADR-004]: Calcula o atraso de backoff exponencial (2^tentativas * 30s).
 * @param tentativasJaIncrementadas - Contador de tentativas já incrementado após a falha.
 * @returns Atraso em segundos até a próxima tentativa.
 */
function calcularAtrasoBackoffSegundos(tentativasJaIncrementadas: number): number {
  return 2 ** tentativasJaIncrementadas * BACKOFF_BASE_SEGUNDOS;
}

/**
 * [AL-04 / RF022 / RF023 / RF027 / ADR-004]: Caso de uso puro que drena um lote
 * de eventos do outbox de alertas, verifica preferências da UBS, busca farmacêuticos
 * responsáveis ativos, envia e-mail e atualiza conclusão ou retentativa com backoff exponencial.
 */
export class ProcessarEventosOutboxAlertasUseCase {
  private readonly frontendUrl: string;
  private readonly loteLimite: number;
  private readonly leaseSegundos: number;

  constructor(
    private readonly outboxRepo: OutboxAlertasRepositoryPort,
    private readonly notificadorEmail: NotificadorEmailAlertaPort,
    config: ConfigProcessarOutboxAlertas = {},
    private readonly logger?: AlertasDiarioLoggerPort,
  ) {
    this.frontendUrl = (config.frontendUrl ?? "http://localhost:5173").replace(
      /\/+$/,
      "",
    );
    this.loteLimite = config.loteLimite ?? DEFAULT_OUTBOX_LOTE_LIMITE;
    this.leaseSegundos = config.leaseSegundos ?? DEFAULT_OUTBOX_LEASE_SEGUNDOS;
  }

  /**
   * [AL-04 / ADR-004]: Reserva lote elegível em transação curta e processa cada evento fora de locks.
   * @param agora - Instante de referência injetável para testes determinísticos.
   * @returns Contadores consolidados de execução do lote.
   * @throws Propaga erro apenas se a reserva inicial do lote falhar.
   */
  async execute(agora: Date = new Date()): Promise<ResumoProcessamentoOutbox> {
    const eventos = await this.outboxRepo.reservarEventosPendentes(
      this.loteLimite,
      agora,
      this.leaseSegundos,
    );

    const resumo: ResumoProcessamentoOutbox = {
      reservados: eventos.length,
      enviados: 0,
      ignoradosPreferencia: 0,
      semDestinatario: 0,
      falhasTemporarias: 0,
      falhasDefinitivas: 0,
    };

    for (const evento of eventos) {
      await this.processarEvento(evento, agora, resumo);
    }

    return resumo;
  }

  /**
   * [AL-04 / RF027 / ADR-004]: Processa um evento reservado verificando preferências, destinatários e backoff em falha.
   * @param evento - Evento outbox já reservado em status PROCESSANDO.
   * @param agora - Instante de referência do ciclo.
   * @param resumo - Acumulador de métricas do lote atualizado por efeito colateral.
   */
  private async processarEvento(
    evento: EventoOutboxAlerta,
    agora: Date,
    resumo: ResumoProcessamentoOutbox,
  ): Promise<void> {
    const preferencias = await this.outboxRepo.lerPreferenciasEmailUbs(
      evento.ubsId,
    );
    if (!this.notificacaoHabilitada(evento.payload.tipoAlerta, preferencias)) {
      await this.outboxRepo.marcarProcessado(evento.id, agora, null);
      resumo.ignoradosPreferencia += 1;
      this.logger?.log?.(
        `Evento outbox ${evento.id} (ubsId=${evento.ubsId}) ignorado por preferência de e-mail`,
      );
      return;
    }

    const destinatarios = await this.outboxRepo.buscarDestinatariosAlerta(
      evento.ubsId,
    );
    if (destinatarios.length === 0) {
      await this.outboxRepo.marcarProcessado(
        evento.id,
        agora,
        "SEM_DESTINATARIO",
      );
      resumo.semDestinatario += 1;
      this.logger?.log?.(
        `Evento outbox ${evento.id} (ubsId=${evento.ubsId}) concluído sem envio: SEM_DESTINATARIO`,
      );
      return;
    }

    const notificacao = this.montarNotificacaoEmail(
      evento.payload,
      destinatarios,
    );

    try {
      await this.notificadorEmail.enviarNotificacaoAlerta(
        notificacao,
        evento.id,
      );
      await this.outboxRepo.marcarProcessado(evento.id, agora, null);
      resumo.enviados += 1;
      this.logger?.log?.(
        `Evento outbox ${evento.id} (ubsId=${evento.ubsId}) enviado (destinatarios=${destinatarios.length})`,
      );
    } catch (error) {
      const novasTentativas = evento.tentativas + 1;
      const virouFalha = novasTentativas >= MAX_TENTATIVAS_OUTBOX;
      const novoStatus = virouFalha ? "FALHA" : "PENDENTE";
      const atrasoSegundos = calcularAtrasoBackoffSegundos(novasTentativas);
      const proximaTentativaEm = virouFalha
        ? agora
        : new Date(agora.getTime() + atrasoSegundos * 1000);
      const erroMensagem = (
        error instanceof Error ? error.message : String(error)
      ).slice(0, 1000);

      await this.outboxRepo.registrarFalha({
        eventoId: evento.id,
        tentativas: novasTentativas,
        status: novoStatus,
        proximaTentativaEm,
        erroMensagem,
      });

      if (virouFalha) {
        resumo.falhasDefinitivas += 1;
      } else {
        resumo.falhasTemporarias += 1;
      }

      this.logger?.error(
        `Falha ao processar evento outbox ${evento.id} (ubsId=${evento.ubsId}, tentativas=${novasTentativas}, status=${novoStatus}): ${erroMensagem}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  /**
   * [AL-04 / RF027]: Verifica se a UBS habilitou notificação por e-mail para a categoria do alerta.
   * @param tipoAlerta - Tipo de alerta de vencimento ou ruptura.
   * @param preferencias - Preferências gravadas da UBS (ou null para padrão habilitado).
   * @returns Verdadeiro quando o envio está autorizado pela UBS.
   */
  private notificacaoHabilitada(
    tipoAlerta: TipoAlertaEstoque,
    preferencias: PreferenciasEmailUbs | null,
  ): boolean {
    const prefs = preferencias ?? {
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
    };
    return TIPOS_VENCIMENTO.has(tipoAlerta)
      ? prefs.notificarEmailVencimento
      : prefs.notificarEmailRuptura;
  }

  /**
   * [AL-04 / NF003]: Monta assunto, corpo em texto plano e HTML escapado para o e-mail de alerta sanitário.
   * @param payload - Dados do evento gravado em outbox_events.
   * @param destinatarios - Farmacêuticos responsáveis ativos da UBS.
   * @returns DTO pronto para envio pela porta de notificação.
   */
  private montarNotificacaoEmail(
    payload: PayloadEventoAlertaOutbox,
    destinatarios: Array<{ nome: string; email: string }>,
  ): NotificacaoAlertaEmailDto {
    const severidadeLabel =
      payload.severidade === "CRITICO" ? "CRÍTICO" : "ATENÇÃO";
    const tipoLabel = rotuloTipoAlerta(payload.tipoAlerta);
    const linkCentral = `${this.frontendUrl}/alertas`;
    const ehVencimento = TIPOS_VENCIMENTO.has(payload.tipoAlerta);

    const assunto = `[FarmaUBS][${severidadeLabel}] ${tipoLabel}: ${payload.produtoNome} — ${payload.ubsNome}`;

    const detalhesTexto = ehVencimento
      ? [
          `Lote: ${payload.numeroLote ?? "Não informado"}`,
          `Validade: ${formatarDataPtBr(payload.dataValidade)}`,
          `Dias para vencer: ${payload.diasParaVencer ?? "Não informado"}`,
          `Saldo do lote: ${payload.saldoAtual}`,
        ]
      : [
          `Saldo atual consolidado: ${payload.saldoAtual}`,
          `Cobertura estimada: ${payload.coberturaDias !== null ? `${payload.coberturaDias} dia(s)` : "Não informada"}`,
          `Ponto de pedido: ${payload.pontoPedidoDias !== null ? `${payload.pontoPedidoDias} dia(s)` : "Não informado"}`,
        ];

    const corpoTexto = [
      `Alerta Sanitário FarmaUBS (${severidadeLabel})`,
      ``,
      `Unidade (UBS): ${payload.ubsNome}`,
      `Tipo de alerta: ${tipoLabel}`,
      `Medicamento: ${payload.produtoNome} (${payload.apresentacao})`,
      ...detalhesTexto,
      ``,
      `Acesse a Central de Alertas: ${linkCentral}`,
    ].join("\n");

    const detalhesHtml = ehVencimento
      ? [
          `<li><strong>Lote:</strong> ${escaparHtml(payload.numeroLote ?? "Não informado")}</li>`,
          `<li><strong>Validade:</strong> ${escaparHtml(formatarDataPtBr(payload.dataValidade))}</li>`,
          `<li><strong>Dias para vencer:</strong> ${escaparHtml(String(payload.diasParaVencer ?? "Não informado"))}</li>`,
          `<li><strong>Saldo do lote:</strong> ${escaparHtml(String(payload.saldoAtual))}</li>`,
        ]
      : [
          `<li><strong>Saldo atual consolidado:</strong> ${escaparHtml(String(payload.saldoAtual))}</li>`,
          `<li><strong>Cobertura estimada:</strong> ${escaparHtml(payload.coberturaDias !== null ? `${payload.coberturaDias} dia(s)` : "Não informada")}</li>`,
          `<li><strong>Ponto de pedido:</strong> ${escaparHtml(payload.pontoPedidoDias !== null ? `${payload.pontoPedidoDias} dia(s)` : "Não informado")}</li>`,
        ];

    const corpoHtml = [
      `<div style="font-family: Arial, sans-serif; color: #1f2937;">`,
      `  <h2>Alerta Sanitário FarmaUBS — ${escaparHtml(severidadeLabel)}</h2>`,
      `  <p><strong>Unidade (UBS):</strong> ${escaparHtml(payload.ubsNome)}</p>`,
      `  <p><strong>Tipo de alerta:</strong> ${escaparHtml(tipoLabel)}</p>`,
      `  <p><strong>Medicamento:</strong> ${escaparHtml(payload.produtoNome)} (${escaparHtml(payload.apresentacao)})</p>`,
      `  <ul>`,
      ...detalhesHtml.map((linha) => `    ${linha}`),
      `  </ul>`,
      `  <p><a href="${escaparHtml(linkCentral)}">Abrir Central de Alertas no FarmaUBS</a></p>`,
      `</div>`,
    ].join("\n");

    return {
      destinatarios,
      ubsNome: payload.ubsNome,
      assunto,
      corpoTexto,
      corpoHtml,
    };
  }
}
