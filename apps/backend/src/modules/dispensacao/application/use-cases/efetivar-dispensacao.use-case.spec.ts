import { EfetivarDispensacaoUseCase } from "./efetivar-dispensacao.use-case";
import type { DispensacaoRepositoryPort } from "../../domain/ports/dispensacao.repository.port";

describe("EfetivarDispensacaoUseCase — Recálculo de Alertas (Camada A)", () => {
  const contextoPadrao = {
    municipioId: "0194e43e-a6fb-7389-9a74-94c039755ef0",
    unidadeId: "0194e43e-a6fb-7389-9a74-94c039755ef1",
    dispensadorId: "0194e43e-a6fb-7389-9a74-94c039755ef2",
    dispensadorNome: "Farmacêutico Responsável",
  };

  it("mantém a dispensação efetivada e registra log quando o recálculo de alertas falha", async () => {
    const repoMock: jest.Mocked<DispensacaoRepositoryPort> = {
      obterOuCriarPaciente: jest.fn().mockResolvedValue({
        id: "paciente-1",
        nomeCompleto: "Carlos Silva",
        cpf: "12345678909",
        cns: "123456789012345",
      }),
      bloquearLoteParaUpdate: jest.fn().mockResolvedValue({
        id: "lote-1",
        numeroLote: "LOT-01",
        unidadeId: contextoPadrao.unidadeId,
        medicamentoId: "med-1",
        medicamentoNome: "Paracetamol 500mg",
        antimicrobiano: false,
        saldoAtual: 50,
        dataValidade: "2028-06-01",
      }),
      decrementarSaldoLote: jest.fn().mockResolvedValue(30),
      registrarDispensacaoAtomica: jest.fn().mockResolvedValue({
        id: "dispensacao-1",
        numeroAtendimento: "DISP-001",
        dataAtendimento: new Date("2026-10-21T12:00:00.000Z"),
        status: "concluida",
        paciente: {
          id: "paciente-1",
          nomeCompleto: "Carlos Silva",
          cpf: "12345678909",
          cns: "123456789012345",
        },
        dispensador: {
          id: contextoPadrao.dispensadorId,
          nomeCompleto: contextoPadrao.dispensadorNome,
        },
        itens: [
          {
            itemId: "item-1",
            medicamentoId: "med-1",
            medicamentoNome: "Paracetamol 500mg",
            loteId: "lote-1",
            numeroLote: "LOT-01",
            quantidadeDispensada: 20,
            saldoRestanteLote: 30,
          },
        ],
      }),
    };

    const logger = { error: jest.fn() };
    const recalculoFake = {
      recalcular: jest
        .fn()
        .mockRejectedValue(new Error("Falha simulada na dispensação")),
    };

    const useCase = new EfetivarDispensacaoUseCase(
      repoMock,
      logger,
      recalculoFake,
    );

    const resultado = await useCase.execute(
      {
        paciente: {
          cns: "123456789012345",
          cpf: "12345678909",
          nomeCompleto: "Carlos Silva",
          dataNascimento: "1990-01-01",
        },
        itens: [
          {
            loteId: "lote-1",
            medicamentoId: "med-1",
            quantidadeDispensada: 20,
          },
        ],
      },
      contextoPadrao,
      new Date("2026-10-21T12:00:00.000Z"),
    );

    expect(resultado.status).toBe("concluida");
    expect(resultado.itens[0].saldoRestanteLote).toBe(30);
    expect(repoMock.registrarDispensacaoAtomica).toHaveBeenCalledTimes(1);
    expect(recalculoFake.recalcular).toHaveBeenCalledWith({
      municipioId: contextoPadrao.municipioId,
      ubsId: contextoPadrao.unidadeId,
    });
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("Falha simulada na dispensação"),
      expect.any(String),
    );
  });
});
