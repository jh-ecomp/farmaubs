import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import {
  PerfilCodigo,
  lotePossuiValidadeCurtaNoRecebimento,
} from "@farmaubs/shared";
import { renderWithProviders, userEvent } from "../../test/test-utils";
import { alertasService } from "../../services/alertas.service";
import { CentralAlertasPage } from "./index";
import { ParametrosOperacionaisModal } from "./components/ParametrosOperacionaisModal";
import { ConfirmarValidadeCurtaModal } from "../../features/recebimento/components/ConfirmarValidadeCurtaModal";

vi.mock("../../services/alertas.service", () => ({
  alertasService: {
    obterResumo: vi.fn(),
    listarAlertas: vi.fn(),
    marcarAlertaLido: vi.fn(),
    marcarTodosLidos: vi.fn(),
    reavaliarAlertas: vi.fn(),
    obterParametros: vi.fn(),
    atualizarParametros: vi.fn(),
  },
}));

describe("Épico 6 Frontend — Alertas, Parâmetros e Validade Curta (AL-05 a AL-08)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();

    localStorage.setItem(
      "@FarmaUBS:usuario",
      JSON.stringify({
        id: "usr-rt-1",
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

    vi.mocked(alertasService.obterResumo).mockResolvedValue({
      totalAtivos: 2,
      totalNaoLidos: 2,
      totalCriticos: 1,
      totalAtencao: 1,
      porCategoria: {
        vencimentoCritico: 1,
        vencimentoAtencao: 0,
        rupturaCritica: 0,
        rupturaAtencao: 1,
      },
    });

    vi.mocked(alertasService.obterParametros).mockResolvedValue({
      ubsId: "01950000-0000-7000-8000-000000000001",
      ubsNome: "UBS Centro",
      limiarVencimentoDias: 90,
      estoqueSegurancaDias: 7,
      cafLeadTimeDays: 15,
      janelaConsumoDias: 90,
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
      pontoPedidoDias: 22,
      atualizadoEm: null,
      atualizadoPorNome: null,
    });

    vi.mocked(alertasService.listarAlertas).mockResolvedValue({
      itens: [
        {
          id: "al-1",
          ubsId: "01950000-0000-7000-8000-000000000001",
          produtoId: "prod-1",
          produtoNome: "Losartana Potássica",
          principioAtivo: "Losartana Potássica",
          apresentacao: "50mg Comprimido",
          unidadeMedida: "comp",
          loteId: "lote-1",
          numeroLote: "LT-VENC-01",
          fabricanteNome: "EMS",
          tipoAlerta: "VENCIDO",
          severidade: "CRITICO",
          status: "ATIVO",
          titulo: "Lote vencido",
          descricao: "Vencido há 3 dias",
          saldoAtual: 12,
          consumoMedioDiario: null,
          coberturaDias: null,
          diasParaVencer: -3,
          dataValidade: "2026-12-12",
          lidoEm: null,
          criadoEm: "2026-12-15T10:00:00.000Z",
          atualizadoEm: "2026-12-15T10:00:00.000Z",
        },
      ],
      total: 1,
      pagina: 1,
      limite: 50,
      totalPaginas: 1,
    });
  });

  it("valida lotePossuiValidadeCurtaNoRecebimento (< 180 dias) no pacote @farmaubs/shared (AL-08)", () => {
    expect(
      lotePossuiValidadeCurtaNoRecebimento("2027-04-14", "2026-12-15"),
    ).toEqual({ validadeCurta: true, diasRestantes: 120 });

    expect(
      lotePossuiValidadeCurtaNoRecebimento("2027-07-15", "2026-12-15"),
    ).toEqual({ validadeCurta: false, diasRestantes: 212 });
  });

  it("renderiza Central de Alertas em duas abas e abre baixa rápida para lote vencido (AL-06)", async () => {
    const user = userEvent.setup();

    renderWithProviders(<CentralAlertasPage />, {
      initialEntries: ["/alertas"],
    });

    expect(
      await screen.findByTestId("linha-alerta-vencimento-LT-VENC-01"),
    ).toBeInTheDocument();

    await user.click(screen.getByTestId("btn-baixar-vencimento-LT-VENC-01"));

    expect(
      await screen.findByRole("dialog", { name: /Ajuste Rápido de Estoque/i }),
    ).toBeInTheDocument();
  });

  it("exibe simulador dinâmico para RT e bloqueia edição para Farmacêutico Residente (AL-07)", async () => {
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(
      <ParametrosOperacionaisModal aberto comoModal onFechar={vi.fn()} />,
      { initialEntries: ["/alertas"] },
    );

    const inputLead = await screen.findByLabelText(
      /Tempo Médio de Entrega da CAF/i,
    );
    await user.clear(inputLead);
    await user.type(inputLead, "12");

    const inputSeg = screen.getByLabelText(/Estoque de Segurança/i);
    await user.clear(inputSeg);
    await user.type(inputSeg, "8");

    expect(screen.getByTestId("simulador-ponto-pedido-ubs")).toHaveTextContent(
      "Gatilho de Alerta de Ruptura: 20 dias de cobertura",
    );
    expect(screen.getByTestId("btn-salvar-parametros-ubs")).toBeEnabled();

    unmount();

    // Agora como Farmacêutico Residente (somente leitura)
    localStorage.setItem(
      "@FarmaUBS:usuario",
      JSON.stringify({
        id: "usr-res-1",
        nome: "Dr. João Residente",
        email: "residente@ubs.gov.br",
        perfil: [PerfilCodigo.FARMACEUTICO_RESIDENTE],
        perfilCodigo: PerfilCodigo.FARMACEUTICO_RESIDENTE,
        unidadeIds: ["01950000-0000-7000-8000-000000000001"],
        deveTrocarSenha: false,
      }),
    );

    renderWithProviders(
      <ParametrosOperacionaisModal aberto comoModal onFechar={vi.fn()} />,
      { initialEntries: ["/alertas"] },
    );

    expect(
      await screen.findByTestId("aviso-somente-leitura-parametros"),
    ).toBeInTheDocument();
    expect(
      await screen.findByLabelText(/Tempo Médio de Entrega da CAF/i),
    ).toBeDisabled();
    expect(
      screen.queryByTestId("btn-salvar-parametros-ubs"),
    ).not.toBeInTheDocument();
  });

  it("exige ciência obrigatória no modal de validade curta (< 180 dias) antes de confirmar (AL-08)", async () => {
    const user = userEvent.setup();
    const onConfirmar = vi.fn();

    renderWithProviders(
      <ConfirmarValidadeCurtaModal
        aberto
        submetendo={false}
        onFechar={vi.fn()}
        onConfirmar={onConfirmar}
        itensValidadeCurta={[
          {
            diasRestantes: 120,
            item: {
              idProvisorio: "1",
              produtoId: "p1",
              produtoNome: "Dipirona Sódica",
              concentracao: "500mg",
              formaFarmaceutica: "Comprimido",
              fabricanteId: "f1",
              fabricanteNome: "EMS",
              numeroLote: "LT-CURTO",
              dataValidade: "2027-04-14",
              quantidadeRecebida: 50,
              validadeCurta: true,
            },
          },
        ]}
      />,
    );

    expect(
      screen.getByText(/Alerta de Recebimento: Lote com Validade Curta \(120 dias\)/i),
    ).toBeInTheDocument();

    const btnConfirmar = screen.getByTestId("btn-confirmar-validade-curta");
    expect(btnConfirmar).toBeDisabled();

    await user.click(screen.getByTestId("checkbox-ciencia-validade-curta"));
    expect(btnConfirmar).toBeEnabled();

    await user.click(btnConfirmar);
    await waitFor(() => {
      expect(onConfirmar).toHaveBeenCalledTimes(1);
    });
  });
});
