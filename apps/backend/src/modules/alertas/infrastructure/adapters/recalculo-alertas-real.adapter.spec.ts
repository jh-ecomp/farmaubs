import type { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import { UbsNaoEncontradaException } from "../../domain/errors/parametros-operacionais.errors";
import type { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import { RecalculoAlertasRealAdapter } from "./recalculo-alertas-real.adapter";

describe("RecalculoAlertasRealAdapter (Camada A)", () => {
  const municipioId = "91000000-0000-4000-8000-000000000001";
  const ubsId = "91000000-0000-4000-8000-000000000011";

  const makeTransactionContext = () => {
    const transaction = jest.fn(async (cb: () => Promise<unknown>) => cb());
    const txContext = {
      getManager: jest.fn(() => ({ transaction })),
    } as unknown as TransactionContext;
    return { txContext, transaction };
  };

  it("delega ubsId ao caso de uso dentro de manager.transaction e retorna o contrato ResumoRecalculoAlertasDto", async () => {
    const resumoEsperado = {
      alertasAbertos: 2,
      alertasResolvidos: 1,
      totalAtivos: 4,
    };
    const execute = jest.fn().mockResolvedValue(resumoEsperado);
    const { txContext, transaction } = makeTransactionContext();
    const adapter = new RecalculoAlertasRealAdapter(
      { execute } as unknown as AvaliarAlertasUbsUseCase,
      txContext,
    );

    const resultado = await adapter.recalcular({ municipioId, ubsId });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(ubsId);
    expect(resultado).toEqual(resumoEsperado);
  });

  it("propaga exceção lançada pelo caso de uso", async () => {
    const execute = jest
      .fn()
      .mockRejectedValue(new UbsNaoEncontradaException());
    const { txContext, transaction } = makeTransactionContext();
    const adapter = new RecalculoAlertasRealAdapter(
      { execute } as unknown as AvaliarAlertasUbsUseCase,
      txContext,
    );

    await expect(adapter.recalcular({ municipioId, ubsId })).rejects.toThrow(
      UbsNaoEncontradaException,
    );
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
