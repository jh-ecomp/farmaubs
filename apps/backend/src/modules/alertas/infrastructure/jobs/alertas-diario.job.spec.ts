import { ConfigService } from "@nestjs/config";
import { DataSource, EntityManager, QueryRunner } from "typeorm";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import type { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import type { AlertasDiarioLoggerPort } from "../../domain/ports/alertas-diario-logger.port";
import {
  AlertasDiarioJob,
  calcularMsAteProximaMeiaNoiteBrasil,
} from "./alertas-diario.job";

interface FakeQueryRunnerState {
  connect: jest.Mock<Promise<void>, []>;
  startTransaction: jest.Mock<Promise<void>, []>;
  commitTransaction: jest.Mock<Promise<void>, []>;
  rollbackTransaction: jest.Mock<Promise<void>, []>;
  release: jest.Mock<Promise<void>, []>;
  query: jest.Mock<Promise<unknown>, [string, unknown[]?]>;
  manager: EntityManager;
}

function criarQueryRunnerMock(
  queryImpl: (sql: string, params?: unknown[]) => Promise<unknown>,
): FakeQueryRunnerState {
  return {
    connect: jest.fn().mockResolvedValue(undefined),
    startTransaction: jest.fn().mockResolvedValue(undefined),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    rollbackTransaction: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
    query: jest.fn().mockImplementation(queryImpl),
    manager: {} as EntityManager,
  };
}

describe("AlertasDiarioJob (Camada A)", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("calcularMsAteProximaMeiaNoiteBrasil", () => {
    it("calcula exatamente o tempo até 00h00 de America/Sao_Paulo mesmo após 21h BRT (dia seguinte em UTC)", () => {
      // 2026-06-15 21:30:00 BRT = 2026-06-16 00:30:00 UTC -> faltam 2h30 até 00:00 BRT
      const agora = new Date("2026-06-16T00:30:00.000Z");
      expect(calcularMsAteProximaMeiaNoiteBrasil(agora)).toBe(2.5 * 3_600_000);
    });

    it("calcula 500ms quando faltam 500ms para 00h00 BRT e 24h exatamente na virada", () => {
      const quaseMeiaNoite = new Date("2026-06-16T02:59:59.500Z");
      expect(calcularMsAteProximaMeiaNoiteBrasil(quaseMeiaNoite)).toBe(500);

      const meiaNoiteExata = new Date("2026-06-16T03:00:00.000Z");
      expect(calcularMsAteProximaMeiaNoiteBrasil(meiaNoiteExata)).toBe(
        86_400_000,
      );
    });
  });

  describe("agendamento, flag ALERTAS_DAILY_JOB_ENABLED e ciclo de vida", () => {
    it("não agenda timer quando NODE_ENV=test e ALERTAS_DAILY_JOB_ENABLED não está ativo", () => {
      jest.useFakeTimers();
      const setTimeoutSpy = jest.spyOn(global, "setTimeout");

      const job = new AlertasDiarioJob(
        {} as DataSource,
        new ConfigService({ NODE_ENV: "test" }),
        {} as TransactionContext,
        { execute: jest.fn() } as unknown as AvaliarAlertasUbsUseCase,
      );

      job.onModuleInit();
      expect(setTimeoutSpy).not.toHaveBeenCalled();
      job.onModuleDestroy();
    });

    it("agenda com .unref() em production/development e reagenda na próxima meia-noite mesmo se a execução falhar", async () => {
      jest.useFakeTimers({
        now: new Date("2026-06-16T02:59:59.000Z"), // 23:59:59 BRT
      });

      const unrefSpy = jest.fn();
      const setTimeoutOrig = global.setTimeout;
      const setTimeoutSpy = jest
        .spyOn(global, "setTimeout")
        .mockImplementation((cb, delay) => {
          const handle = setTimeoutOrig(cb, delay);
          handle.unref = unrefSpy;
          return handle;
        });

      const qrFalha = criarQueryRunnerMock(async (sql) => {
        if (sql.includes("FROM public.unidades_saude")) {
          throw new Error("falha transitória de conexão");
        }
        return [];
      });
      const qrSucesso = criarQueryRunnerMock(async () => []);
      const createQueryRunner = jest
        .fn()
        .mockReturnValueOnce(qrFalha)
        .mockReturnValueOnce(qrSucesso);

      const logger: AlertasDiarioLoggerPort = {
        log: jest.fn(),
        error: jest.fn(),
      };

      const job = new AlertasDiarioJob(
        { createQueryRunner } as unknown as DataSource,
        new ConfigService({ NODE_ENV: "production" }),
        new TransactionContext({} as DataSource),
        { execute: jest.fn() } as unknown as AvaliarAlertasUbsUseCase,
        logger,
      );

      job.onModuleInit();
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      expect(setTimeoutSpy).toHaveBeenLastCalledWith(
        expect.any(Function),
        1_000,
      );
      expect(unrefSpy).toHaveBeenCalledTimes(1);

      // Dispara 1º ciclo (falha ao listar UBSs) e confirma reagendamento para 24h depois
      await jest.advanceTimersByTimeAsync(1_000);
      expect(qrFalha.rollbackTransaction).toHaveBeenCalledTimes(1);
      expect(qrFalha.release).toHaveBeenCalledTimes(1);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("falha transitória de conexão"),
        expect.any(String),
      );
      expect(setTimeoutSpy).toHaveBeenCalledTimes(2);
      expect(setTimeoutSpy).toHaveBeenLastCalledWith(
        expect.any(Function),
        86_400_000,
      );

      // Dispara 2º ciclo (sucesso) após 24h
      await jest.advanceTimersByTimeAsync(86_400_000);
      expect(qrSucesso.commitTransaction).toHaveBeenCalledTimes(1);
      expect(setTimeoutSpy).toHaveBeenCalledTimes(3);

      job.onModuleDestroy();
      await jest.advanceTimersByTimeAsync(86_400_000);
      expect(createQueryRunner).toHaveBeenCalledTimes(2);
    });
  });

  describe("isolamento transacional por UBS", () => {
    it("lista UBSs com app.is_admin=true em transação própria e executa cada UBS com app.municipio_id sem interromper em caso de erro", async () => {
      const qrListagem = criarQueryRunnerMock(async (sql) => {
        if (sql.includes("FROM public.unidades_saude")) {
          return [
            { id: "ubs-1", municipio_id: "mun-1" },
            { id: "ubs-2", municipio_id: "mun-2" },
          ];
        }
        return [];
      });
      const qrUbs1 = criarQueryRunnerMock(async () => []);
      const qrUbs2 = criarQueryRunnerMock(async () => []);

      const createQueryRunner = jest
        .fn()
        .mockReturnValueOnce(qrListagem)
        .mockReturnValueOnce(qrUbs1)
        .mockReturnValueOnce(qrUbs2);

      const dataSource = { createQueryRunner } as unknown as DataSource;
      const transactionContext = new TransactionContext(dataSource);

      const execute = jest
        .fn()
        .mockRejectedValueOnce(new Error("erro na ubs-1"))
        .mockResolvedValueOnce({ abertos: 1, resolvidos: 0, totalAtivos: 1 });

      const logger: AlertasDiarioLoggerPort = {
        log: jest.fn(),
        error: jest.fn(),
      };

      const job = new AlertasDiarioJob(
        dataSource,
        new ConfigService({ NODE_ENV: "test", ALERTAS_DAILY_JOB_ENABLED: "true" }),
        transactionContext,
        { execute } as unknown as AvaliarAlertasUbsUseCase,
        logger,
      );

      const resumo = await job.executarCicloDiario(
        new Date("2026-06-15T03:05:00.000Z"),
      );

      expect(resumo).toEqual({ totalUbs: 2, sucessos: 1, falhas: 1 });

      expect(qrListagem.query).toHaveBeenNthCalledWith(
        1,
        "SELECT set_config('app.is_admin', 'true', true)",
      );
      expect(qrListagem.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining("WHERE m.ativo = true"),
      );
      expect(qrListagem.commitTransaction).toHaveBeenCalledTimes(1);
      expect(qrListagem.release).toHaveBeenCalledTimes(1);

      expect(qrUbs1.query).toHaveBeenCalledWith(
        "SELECT set_config('app.municipio_id', $1, true), set_config('app.is_admin', 'false', true)",
        ["mun-1"],
      );
      expect(qrUbs1.rollbackTransaction).toHaveBeenCalledTimes(1);
      expect(qrUbs1.release).toHaveBeenCalledTimes(1);

      expect(qrUbs2.query).toHaveBeenCalledWith(
        "SELECT set_config('app.municipio_id', $1, true), set_config('app.is_admin', 'false', true)",
        ["mun-2"],
      );
      expect(qrUbs2.commitTransaction).toHaveBeenCalledTimes(1);
      expect(qrUbs2.release).toHaveBeenCalledTimes(1);

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("ubs-1"),
        expect.any(String),
      );
    });
  });
});
