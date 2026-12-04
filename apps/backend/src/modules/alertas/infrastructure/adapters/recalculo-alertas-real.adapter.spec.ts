import { UbsNaoEncontradaException } from "../../domain/errors/parametros-operacionais.errors";
import type { AvaliarAlertasUbsUseCase } from "../../application/use-cases/avaliar-alertas-ubs.use-case";
import { RecalculoAlertasRealAdapter } from "./recalculo-alertas-real.adapter";

describe("RecalculoAlertasRealAdapter (Camada A)", () => {
  const municipioId = "91000000-0000-4000-8000-000000000001";
  const ubsId = "91000000-0000-4000-8000-000000000011";

  it("delega ubsId ao caso de uso e retorna o contrato ResumoRecalculoAlertasDto", async () => {
    const resumoEsperado = {
      alertasAbertos: 2,
      alertasResolvidos: 1,
      totalAtivos: 4,
    };
    const execute = jest.fn().mockResolvedValue(resumoEsperado);
    const adapter = new RecalculoAlertasRealAdapter({
      execute,
    } as unknown as AvaliarAlertasUbsUseCase);

    const resultado = await adapter.recalcular({ municipioId, ubsId });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(ubsId);
    expect(resultado).toEqual(resumoEsperado);
  });

  it("propaga exceção lançada pelo caso de uso", async () => {
    const execute = jest
      .fn()
      .mockRejectedValue(new UbsNaoEncontradaException());
    const adapter = new RecalculoAlertasRealAdapter({
      execute,
    } as unknown as AvaliarAlertasUbsUseCase);

    await expect(adapter.recalcular({ municipioId, ubsId })).rejects.toThrow(
      UbsNaoEncontradaException,
    );
  });
});
