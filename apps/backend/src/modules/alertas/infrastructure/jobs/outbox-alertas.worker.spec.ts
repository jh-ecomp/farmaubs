import { ConfigService } from "@nestjs/config";
import type { ProcessarEventosOutboxAlertasUseCase } from "../../application/use-cases/processar-eventos-outbox-alertas.use-case";
import type { AlertasDiarioLoggerPort } from "../../domain/ports/alertas-diario-logger.port";
import {
  DEFAULT_OUTBOX_POLL_INTERVAL_MS,
  OutboxAlertasWorker,
} from "./outbox-alertas.worker";

describe("OutboxAlertasWorker (Camada A)", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("não agenda timer quando NODE_ENV=test e OUTBOX_WORKER_ENABLED não está ativo", () => {
    jest.useFakeTimers();
    const setTimeoutSpy = jest.spyOn(global, "setTimeout");
    const useCase = {
      execute: jest.fn(),
    } as unknown as ProcessarEventosOutboxAlertasUseCase;

    const worker = new OutboxAlertasWorker(
      new ConfigService({ NODE_ENV: "test" }),
      useCase,
    );
    worker.onModuleInit();

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    worker.onModuleDestroy();
  });

  it("agenda com .unref(), usa OUTBOX_POLL_INTERVAL_MS e reagenda após falha sem vazar no destroy", async () => {
    jest.useFakeTimers();

    const unrefSpy = jest.fn();
    const setTimeoutOrig = global.setTimeout;
    const setTimeoutSpy = jest
      .spyOn(global, "setTimeout")
      .mockImplementation((cb, delay) => {
        const handle = setTimeoutOrig(cb, delay);
        handle.unref = unrefSpy;
        return handle;
      });

    const executeMock = jest
      .fn()
      .mockRejectedValueOnce(new Error("erro transitório"))
      .mockResolvedValueOnce({
        reservados: 0,
        enviados: 0,
        ignoradosPreferencia: 0,
        semDestinatario: 0,
        falhasTemporarias: 0,
        falhasDefinitivas: 0,
      });
    const logger: AlertasDiarioLoggerPort = {
      log: jest.fn(),
      error: jest.fn(),
    };

    const worker = new OutboxAlertasWorker(
      new ConfigService({
        NODE_ENV: "production",
        OUTBOX_POLL_INTERVAL_MS: "5000",
      }),
      { execute: executeMock } as unknown as ProcessarEventosOutboxAlertasUseCase,
      logger,
    );

    worker.onModuleInit();
    expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 5000);
    expect(unrefSpy).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(5000);
    expect(executeMock).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("erro transitório"),
      expect.any(String),
    );
    expect(setTimeoutSpy).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(5000);
    expect(executeMock).toHaveBeenCalledTimes(2);
    expect(setTimeoutSpy).toHaveBeenCalledTimes(3);

    worker.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(20000);
    expect(executeMock).toHaveBeenCalledTimes(2);
  });

  it("usa intervalo padrão de 15000ms quando OUTBOX_POLL_INTERVAL_MS não é informado e evita sobreposição", async () => {
    jest.useFakeTimers();
    const setTimeoutSpy = jest.spyOn(global, "setTimeout");

    let resolverPrimeiro!: () => void;
    const primeiro = new Promise<void>((resolve) => {
      resolverPrimeiro = resolve;
    });

    const executeMock = jest.fn(async () => {
      await primeiro;
      return {
        reservados: 1,
        enviados: 1,
        ignoradosPreferencia: 0,
        semDestinatario: 0,
        falhasTemporarias: 0,
        falhasDefinitivas: 0,
      };
    });

    const worker = new OutboxAlertasWorker(
      new ConfigService({
        NODE_ENV: "test",
        OUTBOX_WORKER_ENABLED: "true",
      }),
      { execute: executeMock } as unknown as ProcessarEventosOutboxAlertasUseCase,
    );

    worker.onModuleInit();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(
      expect.any(Function),
      DEFAULT_OUTBOX_POLL_INTERVAL_MS,
    );
    worker.onModuleDestroy();

    const p1 = worker.executarCiclo();
    const p2 = worker.executarCiclo();
    expect(await p2).toBeNull();
    expect(executeMock).toHaveBeenCalledTimes(1);

    resolverPrimeiro();
    expect((await p1)?.enviados).toBe(1);
  });
});
