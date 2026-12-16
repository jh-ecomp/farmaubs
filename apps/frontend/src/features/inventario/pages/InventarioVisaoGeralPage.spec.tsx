import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { PerfilCodigo } from "@farmaubs/shared";
import { renderWithProviders, userEvent } from "../../../test/test-utils";
import { inventarioService } from "../../../services/inventario.service";
import { InventarioVisaoGeralPage } from "./InventarioVisaoGeralPage";
import {
  cancelarCicloSchema,
  justificarDivergenciaSchema,
  salvarContagemItemSchema,
} from "../schemas/inventario.schemas";

vi.mock("../../../services/inventario.service", async () => {
  const actual = await vi.importActual<
    typeof import("../../../services/inventario.service")
  >("../../../services/inventario.service");
  return {
    ...actual,
    inventarioService: {
      consultarCicloAtivo: vi.fn(),
      listarHistoricoCiclos: vi.fn(),
      iniciarCiclo: vi.fn(),
      cancelarCiclo: vi.fn(),
      consultarMapaDivergencias: vi.fn(),
      sincronizarContagensLote: vi.fn(),
      salvarContagemItem: vi.fn(),
      homologarCiclo: vi.fn(),
      consultarAtaOficial: vi.fn(),
      exportarInventarioXlsx: vi.fn(),
    },
  };
});

describe("InventarioVisaoGeralPage & Schemas (Épico 5 — IN-05 a IN-08)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();

    localStorage.setItem(
      "@FarmaUBS:usuario",
      JSON.stringify({
        id: "usr-farma-1",
        nome: "Dra. Maria das Graças",
        email: "farma@ubs.gov.br",
        perfil: [PerfilCodigo.FARMACEUTICO_RESPONSAVEL],
        perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
        unidadeIds: ["01950000-0000-7000-8000-000000000001"],
        deveTrocarSenha: false,
      }),
    );
    localStorage.setItem(
      "@FarmaUBS:expiresAt",
      new Date(Date.now() + 3600_000).toISOString(),
    );
  });

  it("valida estritamente schemas Zod de contagem, cancelamento e motivo 'OUTROS' (>= 15 chars)", () => {
    expect(
      salvarContagemItemSchema.safeParse({ quantidadeFisica: 45 }).success,
    ).toBe(true);
    expect(
      salvarContagemItemSchema.safeParse({ quantidadeFisica: -1 }).success,
    ).toBe(false);

    expect(
      cancelarCicloSchema.safeParse({ motivoCancelamento: "curto" }).success,
    ).toBe(false);
    expect(
      cancelarCicloSchema.safeParse({
        motivoCancelamento: "Recebimento emergencial da CAF",
      }).success,
    ).toBe(true);

    expect(
      justificarDivergenciaSchema.safeParse({
        itemId: "item-1",
        motivoDivergencia: "OUTROS",
        justificativaDivergencia: "curto",
      }).success,
    ).toBe(false);

    expect(
      justificarDivergenciaSchema.safeParse({
        itemId: "item-1",
        motivoDivergencia: "OUTROS",
        justificativaDivergencia:
          "Entrega da CAF descarregada sem presenca do farmaceutico",
      }).success,
    ).toBe(true);
  });

  it("exibe card de ciclo ativo com progressbar acessível (50%) e desabilita botão de iniciar novo ciclo (IN-05)", async () => {
    vi.mocked(inventarioService.consultarCicloAtivo).mockResolvedValue({
      cicloAtivo: {
        id: "ciclo-ativo-1",
        ubsId: "01950000-0000-7000-8000-000000000001",
        numeroCiclo: "INV-2026-0004",
        status: "EM_ANDAMENTO",
        iniciadoEm: "2026-12-01T10:00:00.000Z",
        observacoesAbertura: "Fechamento de dezembro",
        abertoPor: { id: "usr-farma-1", nome: "Dra. Maria das Graças" },
        totalItens: 2,
        itensConferidos: 1,
        percentualConcluido: 50,
        totalDivergencias: 0,
      },
    });

    vi.mocked(inventarioService.consultarMapaDivergencias).mockResolvedValue({
      cicloId: "ciclo-ativo-1",
      totalItens: 2,
      totalConferidos: 1,
      totalConformes: 1,
      totalDivergentes: 0,
      totalPendentesJustificativa: 0,
      items: [
        {
          id: "item-1",
          cicloId: "ciclo-ativo-1",
          produtoId: "prod-1",
          loteId: "lote-1",
          medicamento: "Dipirona Sódica 500mg",
          principioAtivo: "Dipirona Sódica",
          apresentacao: "500mg Comprimido",
          numeroLote: "LT-DIP-01",
          dataValidade: "2027-08-15",
          quantidadeTeorica: 50,
          quantidadeFisica: 50,
          divergencia: 0,
          motivoDivergencia: null,
          justificativaDivergencia: null,
          situacao: "CONFORME",
          conferidoPorId: "usr-farma-1",
          conferidoEm: "2026-12-01T10:05:00.000Z",
        },
        {
          id: "item-2",
          cicloId: "ciclo-ativo-1",
          produtoId: "prod-2",
          loteId: "lote-2",
          medicamento: "Amoxicilina 500mg",
          principioAtivo: "Amoxicilina",
          apresentacao: "500mg Cápsula",
          numeroLote: "LT-AMX-02",
          dataValidade: "2027-06-15",
          quantidadeTeorica: 20,
          quantidadeFisica: null,
          divergencia: null,
          motivoDivergencia: null,
          justificativaDivergencia: null,
          situacao: "NAO_CONFERIDO",
          conferidoPorId: null,
          conferidoEm: null,
        },
      ],
    });

    vi.mocked(inventarioService.listarHistoricoCiclos).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    });

    renderWithProviders(<InventarioVisaoGeralPage />, {
      initialEntries: ["/inventario"],
    });

    const progressbar = await screen.findByRole("progressbar", {
      name: /progresso da contagem física/i,
    });
    expect(progressbar).toHaveAttribute("aria-valuenow", "50");
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuemax", "100");

    expect(
      screen.getByTestId("btn-iniciar-novo-inventario"),
    ).toBeDisabled();
    expect(screen.getByTestId("btn-continuar-contagem")).toBeEnabled();
  });

  it("permite abrir novo ciclo quando não há ciclo ativo e redireciona para a bancada de contagem (IN-05 / IN-06)", async () => {
    const user = userEvent.setup();

    vi.mocked(inventarioService.consultarCicloAtivo)
      .mockResolvedValueOnce({ cicloAtivo: null })
      .mockResolvedValue({
        cicloAtivo: {
          id: "ciclo-novo-99",
          ubsId: "01950000-0000-7000-8000-000000000001",
          numeroCiclo: "INV-2026-0099",
          status: "EM_ANDAMENTO",
          iniciadoEm: "2026-12-04T12:00:00.000Z",
          observacoesAbertura: null,
          abertoPor: { id: "usr-farma-1", nome: "Dra. Maria das Graças" },
          totalItens: 1,
          itensConferidos: 0,
          percentualConcluido: 0,
          totalDivergencias: 0,
        },
      });

    vi.mocked(inventarioService.iniciarCiclo).mockResolvedValue({
      id: "ciclo-novo-99",
      ubsId: "01950000-0000-7000-8000-000000000001",
      numeroCiclo: "INV-2026-0099",
      status: "EM_ANDAMENTO",
      iniciadoEm: "2026-12-04T12:00:00.000Z",
      observacoesAbertura: null,
      abertoPor: { id: "usr-farma-1", nome: "Dra. Maria das Graças" },
      totalItens: 1,
      itensConferidos: 0,
      percentualConcluido: 0,
      totalDivergencias: 0,
    });

    vi.mocked(inventarioService.consultarMapaDivergencias).mockResolvedValue({
      cicloId: "ciclo-novo-99",
      totalItens: 1,
      totalConferidos: 0,
      totalConformes: 0,
      totalDivergentes: 0,
      totalPendentesJustificativa: 0,
      items: [
        {
          id: "item-1",
          cicloId: "ciclo-novo-99",
          produtoId: "prod-1",
          loteId: "lote-1",
          medicamento: "Losartana Potássica 50mg",
          principioAtivo: "Losartana Potássica",
          apresentacao: "50mg Comprimido",
          numeroLote: "LT-LOS-01",
          dataValidade: "2027-03-28",
          quantidadeTeorica: 50,
          quantidadeFisica: null,
          divergencia: null,
          motivoDivergencia: null,
          justificativaDivergencia: null,
          situacao: "NAO_CONFERIDO",
          conferidoPorId: null,
          conferidoEm: null,
        },
      ],
    });

    vi.mocked(inventarioService.listarHistoricoCiclos).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    });

    renderWithProviders(<InventarioVisaoGeralPage />, {
      initialEntries: ["/inventario"],
    });

    const btnIniciar = await screen.findByTestId("btn-iniciar-novo-inventario");
    expect(btnIniciar).toBeEnabled();

    await user.click(btnIniciar);
    expect(
      screen.getByTestId("modal-iniciar-ciclo-inventario"),
    ).toBeInTheDocument();

    await user.click(screen.getByTestId("btn-confirmar-iniciar-ciclo"));

    await waitFor(() => {
      expect(inventarioService.iniciarCiclo).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByTestId("secao-contagem-fisica"),
    ).toBeInTheDocument();
  });
});
