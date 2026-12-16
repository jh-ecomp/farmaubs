import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isOutboxWorkerEnabled } from "../../../../config/env.validation";
import {
  ProcessarEventosOutboxAlertasUseCase,
  type ResumoProcessamentoOutbox,
} from "../../application/use-cases/processar-eventos-outbox-alertas.use-case";
import {
  ALERTAS_DIARIO_LOGGER_PORT,
  type AlertasDiarioLoggerPort,
} from "../../domain/ports/alertas-diario-logger.port";

export const DEFAULT_OUTBOX_POLL_INTERVAL_MS = 15_000;

/**
 * [AL-04 / RF022 / RF023 / ADR-004]: Worker in-process que drena periodicamente
 * o outbox de alertas usando setTimeout().unref() para não prender encerramento/testes.
 */
@Injectable()
export class OutboxAlertasWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private destruido = false;
  private emExecucao = false;

  constructor(
    private readonly config: ConfigService,
    private readonly processarOutboxUseCase: ProcessarEventosOutboxAlertasUseCase,
    @Optional()
    @Inject(ALERTAS_DIARIO_LOGGER_PORT)
    private readonly logger?: AlertasDiarioLoggerPort,
  ) {}

  /**
   * [AL-04]: Inicia o polling periódico do outbox na subida do módulo quando habilitado.
   */
  onModuleInit(): void {
    this.destruido = false;
    if (!this.isEnabled()) {
      return;
    }
    this.agendarProximoCiclo();
  }

  /**
   * [AL-04]: Interrompe o agendamento de novos ciclos no encerramento gracioso do módulo.
   */
  onModuleDestroy(): void {
    this.destruido = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /**
   * [AL-04]: Executa um ciclo único do worker do outbox de alertas se não houver ciclo ativo.
   * @param agora - Instante de referência passado ao caso de uso.
   * @returns Resumo do processamento ou null se outro ciclo estiver em andamento.
   */
  async executarCiclo(
    agora: Date = new Date(),
  ): Promise<ResumoProcessamentoOutbox | null> {
    if (this.emExecucao) {
      return null;
    }
    this.emExecucao = true;
    try {
      return await this.processarOutboxUseCase.execute(agora);
    } finally {
      this.emExecucao = false;
    }
  }

  /**
   * [AL-04]: Verifica na configuração de ambiente se o worker do outbox está habilitado.
   * @returns Verdadeiro quando o worker deve rodar neste processo.
   */
  private isEnabled(): boolean {
    return isOutboxWorkerEnabled({
      NODE_ENV: this.config.get<string>("NODE_ENV"),
      OUTBOX_WORKER_ENABLED: this.config.get<string>("OUTBOX_WORKER_ENABLED"),
    });
  }

  /**
   * [AL-04]: Lê `OUTBOX_POLL_INTERVAL_MS` aplicando fallback seguro para 15000 ms.
   * @returns Intervalo positivo em milissegundos entre ciclos de polling.
   */
  private obterIntervaloMs(): number {
    const bruto = this.config.get<string>("OUTBOX_POLL_INTERVAL_MS");
    const parsed = bruto ? parseInt(bruto, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0
      ? parsed
      : DEFAULT_OUTBOX_POLL_INTERVAL_MS;
  }

  /**
   * [AL-04]: Agenda o próximo ciclo com `setTimeout().unref()` para não bloquear shutdown/testes.
   */
  private agendarProximoCiclo(): void {
    if (this.destruido) {
      return;
    }
    const intervaloMs = this.obterIntervaloMs();
    this.timer = setTimeout(() => {
      void this.dispararCicloEReagendar();
    }, intervaloMs);
    this.timer.unref();
  }

  /**
   * [AL-04]: Executa um ciclo do worker registrando eventuais falhas e reagenda no `finally`.
   */
  private async dispararCicloEReagendar(): Promise<void> {
    try {
      await this.executarCiclo();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const trace = error instanceof Error ? error.stack : undefined;
      this.logger?.error(
        `Falha ao executar ciclo do outbox de alertas: ${msg}`,
        trace,
      );
    } finally {
      this.agendarProximoCiclo();
    }
  }
}
