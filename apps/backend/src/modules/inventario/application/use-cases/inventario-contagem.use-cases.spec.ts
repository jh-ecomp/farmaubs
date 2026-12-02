import {
  calcularDivergencia,
  validarJustificativaDivergencia,
} from "@farmaubs/shared";
import {
  CicloNaoEditavelException,
  ItemInventarioNaoEncontradoException,
  JustificativaObrigatoriaException,
  TamanhoMinimoJustificativaException,
} from "../../domain/errors/inventario-contagem.errors";
import type { RepositorioInventarioItensPort } from "../../domain/ports/inventario-itens.repository.port";
import { ConsultarMapaDivergenciasUseCase } from "./consultar-mapa-divergencias.use-case";
import { SalvarContagemItemUseCase } from "./salvar-contagem-item.use-case";
import { SalvarContagensLoteUseCase } from "./salvar-contagens-lote.use-case";

describe("IN-03 — Casos de Uso de Contagem e Divergências (Camada A)", () => {
  const makeRepo = (): jest.Mocked<RepositorioInventarioItensPort> => ({
    buscarCicloStatus: jest.fn(),
    buscarItensParaContagem: jest.fn(),
    atualizarContagem: jest.fn(),
    atualizarContagensEmLote: jest.fn(),
    listarMapaDivergencias: jest.fn(),
  });

  it("calcularDivergencia e validarJustificativaDivergencia aplicam regras sanitárias e limpeza em divergência zero", () => {
    expect(calcularDivergencia(90, 30)).toBe(-60);
    expect(calcularDivergencia(90, 95)).toBe(5);
    expect(calcularDivergencia(90, 90)).toBe(0);

    expect(
      validarJustificativaDivergencia(0, "OUTROS", "qualquer texto"),
    ).toEqual({
      ok: true,
      motivoDivergencia: null,
      justificativaDivergencia: null,
    });

    expect(validarJustificativaDivergencia(5, "OUTROS", "sobra física")).toEqual({
      ok: false,
      code: "TAMANHO_MINIMO_OUTROS",
      message:
        "O motivo 'OUTROS' exige justificativa descritiva com no mínimo 15 caracteres",
    });

    expect(
      validarJustificativaDivergencia(
        5,
        "OUTROS",
        "Caixa extra encontrada no armário auxiliar",
      ),
    ).toEqual({
      ok: true,
      motivoDivergencia: "OUTROS",
      justificativaDivergencia: "Caixa extra encontrada no armário auxiliar",
    });
  });

  it("rejeita divergência sem justificativa ou OUTROS < 15 chars no salvamento individual", async () => {
    const repo = makeRepo();
    repo.buscarItensParaContagem.mockResolvedValue([
      {
        id: "item-1",
        cicloId: "c1",
        cicloStatus: "EM_ANDAMENTO",
        quantidadeTeorica: 90,
      },
    ]);

    const uc = new SalvarContagemItemUseCase(repo);

    await expect(
      uc.execute(
        "c1",
        "item-1",
        { quantidadeFisica: 30 },
        { usuarioId: "u1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(JustificativaObrigatoriaException);

    await expect(
      uc.execute(
        "c1",
        "item-1",
        {
          quantidadeFisica: 95,
          motivoDivergencia: "OUTROS",
          justificativaDivergencia: "sobra física",
        },
        { usuarioId: "u1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(TamanhoMinimoJustificativaException);

    expect(repo.atualizarContagem).not.toHaveBeenCalled();
  });

  it("bloqueia edição em ciclo não EM_ANDAMENTO e item inexistente", async () => {
    const repo = makeRepo();
    const uc = new SalvarContagemItemUseCase(repo);

    repo.buscarItensParaContagem.mockResolvedValue([]);
    await expect(
      uc.execute(
        "c1",
        "item-x",
        { quantidadeFisica: 10 },
        { usuarioId: "u1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(ItemInventarioNaoEncontradoException);

    repo.buscarItensParaContagem.mockResolvedValue([
      {
        id: "item-1",
        cicloId: "c1",
        cicloStatus: "HOMOLOGADO",
        quantidadeTeorica: 10,
      },
    ]);
    await expect(
      uc.execute(
        "c1",
        "item-1",
        { quantidadeFisica: 10 },
        { usuarioId: "u1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(CicloNaoEditavelException);
  });

  it("permite rascunho sem justificativa em lote (autosave) mas bloqueia OUTROS < 15 chars", async () => {
    const repo = makeRepo();
    repo.buscarCicloStatus.mockResolvedValue("EM_ANDAMENTO");
    repo.buscarItensParaContagem.mockResolvedValue([
      {
        id: "item-1",
        cicloId: "c1",
        cicloStatus: "EM_ANDAMENTO",
        quantidadeTeorica: 50,
      },
    ]);
    repo.atualizarContagensEmLote.mockResolvedValue([{} as never]);

    const uc = new SalvarContagensLoteUseCase(repo);

    const ok = await uc.execute(
      "c1",
      [{ itemId: "item-1", quantidadeFisica: 40 }],
      { usuarioId: "u1", unidadeIds: ["ubs-1"] },
    );
    expect(ok.sincronizados).toBe(1);
    expect(repo.atualizarContagensEmLote).toHaveBeenCalledWith([
      expect.objectContaining({
        motivoDivergencia: null,
        justificativaDivergencia: null,
      }),
    ]);

    await expect(
      uc.execute(
        "c1",
        [
          {
            itemId: "item-1",
            quantidadeFisica: 40,
            motivoDivergencia: "OUTROS",
            justificativaDivergencia: "curto",
          },
        ],
        { usuarioId: "u1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(TamanhoMinimoJustificativaException);
  });

  it("consulta mapa de divergências aplicando filtro padrão TODOS", async () => {
    const repo = makeRepo();
    repo.buscarCicloStatus.mockResolvedValue("EM_ANDAMENTO");
    repo.listarMapaDivergencias.mockResolvedValue({
      cicloId: "c1",
      totalItens: 0,
      totalConferidos: 0,
      totalConformes: 0,
      totalDivergentes: 0,
      totalPendentesJustificativa: 0,
      items: [],
    });

    await new ConsultarMapaDivergenciasUseCase(repo).execute("c1", {}, [
      "ubs-1",
    ]);
    expect(repo.listarMapaDivergencias).toHaveBeenCalledWith({
      cicloId: "c1",
      unidadeIds: ["ubs-1"],
      filtro: "TODOS",
      busca: undefined,
    });
  });
});
