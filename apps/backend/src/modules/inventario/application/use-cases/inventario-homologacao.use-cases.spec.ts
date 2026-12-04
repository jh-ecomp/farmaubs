import { verificarProntidaoHomologacao } from "@farmaubs/shared";
import { UnidadeEscopoInvalidaException } from "../../domain/errors/inventario-ciclos.errors";
import {
  CicloComItensPendentesException,
  DivergenciaSemJustificativaException,
} from "../../domain/errors/inventario-homologacao.errors";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";
import { ConsultarAtaOficialUseCase } from "./consultar-ata-oficial.use-case";
import { ExportarInventarioXlsxUseCase } from "./exportar-inventario-xlsx.use-case";
import { HomologarInventarioUseCase } from "./homologar-inventario.use-case";

describe("IN-04 — Homologação, Ata Oficial e Exportação XLSX (Camada A)", () => {
  const makeRepo = (): jest.Mocked<RepositorioInventarioHomologacaoPort> => ({
    homologarCicloAtomico: jest.fn(),
    buscarAtaDetalhada: jest.fn(),
    buscarDadosExportacaoXlsx: jest.fn(),
  });

  it("verificarProntidaoHomologacao identifica itens sem contagem e divergências sem justificativa válida", () => {
    const res = verificarProntidaoHomologacao([
      {
        id: "i1",
        quantidadeTeorica: 10,
        quantidadeFisica: null,
        divergencia: null,
        motivoDivergencia: null,
        justificativaDivergencia: null,
      },
      {
        id: "i2",
        quantidadeTeorica: 10,
        quantidadeFisica: 8,
        divergencia: -2,
        motivoDivergencia: null,
        justificativaDivergencia: null,
      },
      {
        id: "i3",
        quantidadeTeorica: 10,
        quantidadeFisica: 12,
        divergencia: 2,
        motivoDivergencia: "OUTROS",
        justificativaDivergencia: "curto",
      },
      {
        id: "i4",
        quantidadeTeorica: 10,
        quantidadeFisica: 10,
        divergencia: 0,
        motivoDivergencia: null,
        justificativaDivergencia: null,
      },
    ]);

    expect(res.pronto).toBe(false);
    expect(res.itensPendentesContagemIds).toEqual(["i1"]);
    expect(res.itensSemJustificativaIds).toEqual(["i2", "i3"]);

    const ok = verificarProntidaoHomologacao([
      {
        id: "i4",
        quantidadeTeorica: 10,
        quantidadeFisica: 10,
        divergencia: 0,
        motivoDivergencia: null,
        justificativaDivergencia: null,
      },
      {
        id: "i5",
        quantidadeTeorica: 10,
        quantidadeFisica: 15,
        divergencia: 5,
        motivoDivergencia: "OUTROS",
        justificativaDivergencia:
          "Caixa extra localizada no estoque reserva da farmácia",
      },
    ]);
    expect(ok.pronto).toBe(true);
  });

  it("HomologarInventarioUseCase valida vínculo de UBS e propaga erros 422 de prontidão", async () => {
    const repo = makeRepo();
    const uc = new HomologarInventarioUseCase(repo);

    await expect(
      uc.execute("c1", { usuarioId: "u1", unidadeIds: [] }),
    ).rejects.toThrow(UnidadeEscopoInvalidaException);

    repo.homologarCicloAtomico.mockRejectedValueOnce(
      new CicloComItensPendentesException(["i1", "i2"]),
    );
    await expect(
      uc.execute("c1", { usuarioId: "u1", unidadeIds: ["ubs-1"] }),
    ).rejects.toThrow(/2 itens pendentes de contagem física/);

    repo.homologarCicloAtomico.mockRejectedValueOnce(
      new DivergenciaSemJustificativaException(["i3"]),
    );
    await expect(
      uc.execute("c1", { usuarioId: "u1", unidadeIds: ["ubs-1"] }),
    ).rejects.toThrow(DivergenciaSemJustificativaException);
  });

  it("ExportarInventarioXlsxUseCase gera nome sanitizado e retorna buffer", async () => {
    const repo = makeRepo();
    repo.buscarDadosExportacaoXlsx.mockResolvedValue({
      cicloId: "c1",
      numeroCiclo: "INV-2026/01",
      status: "HOMOLOGADO",
      iniciadoEm: "2026-10-01T10:00:00.000Z",
      homologadoEm: "2026-10-01T12:00:00.000Z",
      numeroAta: "ATA-INV-2026/001",
      ubsNome: "UBS Centro",
      municipioNome: "Parnaíba",
      responsavelNome: "Dra. Ana",
      itens: [],
    });
    const gerador = {
      gerarBuffer: jest.fn().mockResolvedValue(Buffer.from("PK\x03\x04")),
    };

    const res = await new ExportarInventarioXlsxUseCase(repo, gerador).execute(
      "c1",
      ["ubs-1"],
    );
    expect(res.filename).toBe("inventario-INV-2026-01.xlsx");
    expect(res.buffer.length).toBeGreaterThan(0);

    await new ConsultarAtaOficialUseCase(repo).execute("c1", ["ubs-1"]);
    expect(repo.buscarAtaDetalhada).toHaveBeenCalledWith("c1", ["ubs-1"]);
  });

  it("HomologarInventarioUseCase mantém a homologação e registra log quando o recálculo de alertas falha", async () => {
    const repo = makeRepo();
    repo.homologarCicloAtomico.mockResolvedValue({
      cicloId: "c1",
      ubsId: "ubs-1",
      numeroCiclo: "INV-2026/01",
      status: "HOMOLOGADO",
      homologadoEm: "2026-10-01T12:00:00.000Z",
      ata: {
        id: "ata-1",
        numeroAta: "ATA-INV-2026/001",
        hashIntegridade: "abc",
        totalItensConferidos: 1,
        totalItensComDivergencia: 0,
        totalUnidadesSobra: 0,
        totalUnidadesFalta: 0,
      },
    });
    const logger = { error: jest.fn() };
    const recalculoFake = {
      recalcular: jest
        .fn()
        .mockRejectedValue(new Error("Falha simulada na homologação")),
    };

    const res = await new HomologarInventarioUseCase(
      repo,
      logger,
      recalculoFake,
    ).execute("c1", { usuarioId: "u1", unidadeIds: ["ubs-1"] });

    expect(res.status).toBe("HOMOLOGADO");
    expect(res.ubsId).toBe("ubs-1");
    expect(recalculoFake.recalcular).toHaveBeenCalledWith({ ubsId: "ubs-1" });
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("Falha simulada na homologação"),
      expect.any(String),
    );
  });
});
