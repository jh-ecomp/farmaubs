import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  FUSO_PADRAO_BRASIL,
  formatarDataCivilBrasil,
} from "@farmaubs/shared";
import { DataSource, QueryRunner } from "typeorm";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import { isAlertasDailyJobEnabled } from "../../../../config/env.validation";
import { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import {
  ALERTAS_DIARIO_LOGGER_PORT,
  type AlertasDiarioLoggerPort,
} from "../../domain/ports/alertas-diario-logger.port";

export interface UbsAlvoDiario {
  id: string;
  municipioId: string;
}

export interface ResumoCicloDiarioAlertas {
  totalUbs: number;
  sucessos: number;
  falhas: number;
}

/**
 * [RF022 / NF003]: Calcula o deslocamento UTC em milissegundos de um fuso IANA no instante informado.
 * @param instante - Data de referência para leitura das partes locais.
 * @param timeZone - Identificador IANA (ex.: America/Sao_Paulo).
 * @returns Offset em milissegundos (negativo para fusos a oeste de UTC).
 */
function obterOffsetFusoMs(instante: Date, timeZone: string): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  const ler = (tipo: string): number =>
    Number(partes.find((parte) => parte.type === tipo)?.value ?? 0);
  const localComoUtc = Date.UTC(
    ler("year"),
    ler("month") - 1,
    ler("day"),
    ler("hour"),
    ler("minute"),
    ler("second"),
    0,
  );
  return localComoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

/**
 * [RF022 / RF023 / NF003]: Calcula os milissegundos restantes até a próxima 00h00 em America/Sao_Paulo.
 * @param agora - Instante de referência para cálculo da próxima meia-noite civil.
 * @returns Atraso positivo em milissegundos até a virada de dia em Brasília.
 */
export function calcularMsAteProximaMeiaNoiteBrasil(
  agora: Date = new Date(),
): number {
  const [ano, mes, dia] = formatarDataCivilBrasil(agora)
    .split("-")
    .map(Number);
  const amanhaLocalComoUtc = Date.UTC(ano, mes - 1, dia + 1, 0, 0, 0, 0);
  const estimativaAlvo =
    amanhaLocalComoUtc - obterOffsetFusoMs(agora, FUSO_PADRAO_BRASIL);
  const alvoExato =
    amanhaLocalComoUtc -
    obterOffsetFusoMs(new Date(estimativaAlvo), FUSO_PADRAO_BRASIL);
  return Math.max(1, alvoExato - agora.getTime());
}

/**
 * [RF022 / RF023 / ADR-010 / ADR-016]: Job diário agendado para 00h00 em America/Sao_Paulo.
 * Lista UBSs ativas usando o critério municipios.ativo = true (unidades_saude não possui coluna ativo),
 * em transação isolada com app.is_admin = 'true', e avalia cada UBS em QueryRunner e transação próprios
 * com app.municipio_id parametrizado para não vazar contexto administrativo entre tenants.
 */
@Injectable()
export class AlertasDiarioJob implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private destruido = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly transactionContext: TransactionContext,
    private readonly avaliarAlertasUbsUseCase: AvaliarAlertasUbsUseCase,
    @Optional()
    @Inject(ALERTAS_DIARIO_LOGGER_PORT)
    private readonly logger?: AlertasDiarioLoggerPort,
  ) {}

  /**
   * [AL-03]: Inicializa o agendamento diário na subida do módulo quando habilitado por ambiente.
   */
  onModuleInit(): void {
    this.destruido = false;
    if (!this.isEnabled()) {
      return;
    }
    this.agendarProximoCiclo();
  }

  /**
   * [AL-03]: Cancela o timer pendente no encerramento gracioso do módulo.
   */
  onModuleDestroy(): void {
    this.destruido = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /**
   * [RF022 / RF023]: Executa o ciclo diário de avaliação de alertas em todas as UBSs ativas.
   * Falhas em uma UBS são registradas no logger opcional e não interrompem as demais.
   * @param agora - Instante de referência passado ao caso de uso de avaliação.
   * @returns Totais de UBSs listadas, sucessos e falhas no ciclo.
   * @throws Propaga erro caso a listagem inicial de UBSs ativas falhe.
   */
  async executarCicloDiario(
    agora: Date = new Date(),
  ): Promise<ResumoCicloDiarioAlertas> {
    const ubsAtivas = await this.listarUbsAtivas();
    let sucessos = 0;
    let falhas = 0;

    for (const ubs of ubsAtivas) {
      try {
        await this.processarUbs(ubs, agora);
        sucessos += 1;
      } catch (error) {
        falhas += 1;
        const msg = error instanceof Error ? error.message : String(error);
        const trace = error instanceof Error ? error.stack : undefined;
        this.logger?.error(
          `Falha ao avaliar alertas da UBS ${ubs.id} (municipioId=${ubs.municipioId}): ${msg}`,
          trace,
        );
      }
    }

    this.logger?.log?.(
      `Ciclo diário de alertas concluído: total=${ubsAtivas.length}, sucessos=${sucessos}, falhas=${falhas}`,
    );

    return {
      totalUbs: ubsAtivas.length,
      sucessos,
      falhas,
    };
  }

  /**
   * [AL-03]: Consulta a flag de ambiente para decidir se o job diário deve rodar neste processo.
   * @returns Verdadeiro quando o job diário está habilitado.
   */
  private isEnabled(): boolean {
    return isAlertasDailyJobEnabled({
      NODE_ENV: this.config.get<string>("NODE_ENV"),
      ALERTAS_DAILY_JOB_ENABLED: this.config.get<string>(
        "ALERTAS_DAILY_JOB_ENABLED",
      ),
    });
  }

  /**
   * [AL-03 / NF003]: Agenda o próximo disparo para 00h00 em America/Sao_Paulo com timer `.unref()`.
   */
  private agendarProximoCiclo(): void {
    if (this.destruido) {
      return;
    }
    const atrasoMs = calcularMsAteProximaMeiaNoiteBrasil(new Date());
    this.timer = setTimeout(() => {
      void this.dispararCicloEReagendar();
    }, atrasoMs);
    this.timer.unref();
  }

  /**
   * [AL-03]: Executa o ciclo diário tratando falhas globais e reagenda o próximo dia no `finally`.
   */
  private async dispararCicloEReagendar(): Promise<void> {
    try {
      await this.executarCicloDiario();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const trace = error instanceof Error ? error.stack : undefined;
      this.logger?.error(
        `Falha ao executar ciclo diário de alertas: ${msg}`,
        trace,
      );
    } finally {
      this.agendarProximoCiclo();
    }
  }

  /**
   * [RF026 / ADR-016]: Lista UBSs de municípios ativos (municipios.ativo = true, pois unidades_saude
   * não possui coluna ativo) em transação própria com app.is_admin local, liberada antes do loop.
   * @returns Lista ordenada de UBSs com seu municipioId para isolamento por tenant.
   */
  private async listarUbsAtivas(): Promise<UbsAlvoDiario[]> {
    const qr: QueryRunner = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query(`SELECT set_config('app.is_admin', 'true', true)`);
      const rows = (await qr.query(
        `SELECT u.id, u.municipio_id
           FROM public.unidades_saude u
           INNER JOIN public.municipios m ON m.id = u.municipio_id
          WHERE m.ativo = true
          ORDER BY u.municipio_id, u.id`,
      )) as Array<{ id: string; municipio_id: string }>;
      await qr.commitTransaction();
      return rows.map((row) => ({
        id: row.id,
        municipioId: row.municipio_id,
      }));
    } catch (error) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await qr.release();
    }
  }

  /**
   * [AL-03 / ADR-016]: Avalia uma UBS em QueryRunner e transação isolados com RLS municipal explícito.
   * @param ubs - Identificadores da UBS e de seu município.
   * @param agora - Instante de referência do ciclo.
   */
  private async processarUbs(ubs: UbsAlvoDiario, agora: Date): Promise<void> {
    const qr: QueryRunner = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query(
        `SELECT set_config('app.municipio_id', $1, true), set_config('app.is_admin', 'false', true)`,
        [ubs.municipioId],
      );
      await this.transactionContext.run(qr, () =>
        this.avaliarAlertasUbsUseCase.execute(ubs.id, agora),
      );
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await qr.release();
    }
  }
}
