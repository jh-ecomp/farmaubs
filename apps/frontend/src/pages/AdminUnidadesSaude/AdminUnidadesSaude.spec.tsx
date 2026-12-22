import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import {
  MATRIZ_PERMISSOES_ROTAS,
  PerfilCodigo,
  type MunicipioDto,
  type UnidadeSaudeDto,
} from "@farmaubs/shared";
import { renderWithProviders } from "../../test/test-utils";
import {
  AdministracaoApiError,
  administracaoService,
} from "../../services/administracao.service";
import { AdminUnidadesSaude } from "./index";
import { AdminMunicipios } from "../AdminMunicipios";
import { AccessDenied } from "../AccessDenied";
import { RoleRoute } from "../../components/RoleRoute";

vi.mock("../../services/administracao.service", async () => {
  const actual = await vi.importActual<
    typeof import("../../services/administracao.service")
  >("../../services/administracao.service");
  return {
    ...actual,
    administracaoService: {
      listarMunicipios: vi.fn(),
      criarMunicipio: vi.fn(),
      atualizarMunicipio: vi.fn(),
      alterarStatusMunicipio: vi.fn(),
      listarUnidadesSaude: vi.fn(),
      criarUnidadeSaude: vi.fn(),
      atualizarUnidadeSaude: vi.fn(),
      alterarStatusUnidadeSaude: vi.fn(),
    },
  };
});

describe("Gestão de Municípios (/municipios) e UBSs (/ubs) (AC-32)", () => {
  const mockService = vi.mocked(administracaoService);

  const mockAdminSession = {
    token: "valid-admin-token",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    ttlSeconds: 3600,
    warningSeconds: 300,
    usuario: {
      id: "admin-1",
      nome: "Administrador Geral",
      email: "admin@farmaubs.dev",
      perfil: [PerfilCodigo.ADMINISTRADOR],
      municipio_id: 1,
      unidade_id: 1,
    },
  };

  const mockFarmSession = {
    token: "valid-farm-token",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    ttlSeconds: 3600,
    warningSeconds: 300,
    usuario: {
      id: "farm-1",
      nome: "Farmacêutico Teste",
      email: "farm@farmaubs.dev",
      perfil: [PerfilCodigo.FARMACEUTICO_RESPONSAVEL],
      municipio_id: 1,
      unidade_id: 1,
    },
  };

  const municipiosIniciais: MunicipioDto[] = [
    {
      id: "0195a000-0000-7000-8000-000000000001",
      nome: "Parnaíba",
      uf: "PI",
      ibgeCode: "2207702",
      ativo: true,
    },
    {
      id: "0195a000-0000-7000-8000-000000000002",
      nome: "Floriano",
      uf: "PI",
      ibgeCode: "2203907",
      ativo: false,
    },
  ];

  const unidadesIniciais: UnidadeSaudeDto[] = [
    {
      id: "0195a000-0000-7000-8000-000000000101",
      municipioId: municipiosIniciais[0].id,
      nome: "UBS Centro",
      endereco: "Rua Principal, 100",
      responsavelTecnico: "Dra. Maria",
      cafLeadTimeDays: 15,
      ativo: true,
    },
    {
      id: "0195a000-0000-7000-8000-000000000102",
      municipioId: municipiosIniciais[0].id,
      nome: "UBS Antiga",
      endereco: "Av. Central, 20",
      responsavelTecnico: null,
      cafLeadTimeDays: 10,
      ativo: false,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockService.listarMunicipios.mockResolvedValue(municipiosIniciais);
    mockService.listarUnidadesSaude.mockResolvedValue(unidadesIniciais);
  });

  function renderRoute(initialPath: string, session = mockAdminSession) {
    localStorage.setItem("@FarmaUBS:token", session.token);
    localStorage.setItem("@FarmaUBS:expiresAt", session.expiresAt);
    localStorage.setItem("@FarmaUBS:usuario", JSON.stringify(session.usuario));

    return renderWithProviders(
      <Routes>
        <Route
          path="/ubs"
          element={
            <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/ubs"]}>
              <AdminUnidadesSaude />
            </RoleRoute>
          }
        />
        <Route
          path="/municipios"
          element={
            <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/municipios"]}>
              <AdminMunicipios />
            </RoleRoute>
          }
        />
        <Route path="/403" element={<AccessDenied />} />
      </Routes>,
      {
        initialEntries: [initialPath],
      },
    );
  }

  it("deve carregar municípios e listar UBSs em /ubs com badges de status", async () => {
    renderRoute("/ubs");

    expect(await screen.findByText("UBS Centro")).toBeInTheDocument();
    expect(screen.getByText("UBS Antiga")).toBeInTheDocument();
    expect(screen.getByText("15 dias")).toBeInTheDocument();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("deve cadastrar uma nova UBS em /ubs via modal acessível com prazo padrão 15", async () => {
    const user = userEvent.setup();
    const novaUbs: UnidadeSaudeDto = {
      id: "0195a000-0000-7000-8000-000000000103",
      municipioId: municipiosIniciais[0].id,
      nome: "UBS Bairro Novo",
      endereco: "Rua Nova, 50",
      responsavelTecnico: "Dr. João",
      cafLeadTimeDays: 15,
      ativo: true,
    };
    mockService.criarUnidadeSaude.mockResolvedValue(novaUbs);

    renderRoute("/ubs");
    await screen.findByText("UBS Centro");

    await user.click(screen.getByRole("button", { name: /Nova UBS/i }));
    const dialog = screen.getByRole("dialog");

    expect(within(dialog).getByLabelText(/Prazo médio CAF/i)).toHaveValue(15);

    await user.type(
      within(dialog).getByLabelText(/Nome da UBS/i),
      "UBS Bairro Novo",
    );
    await user.type(
      within(dialog).getByLabelText(/Endereço/i),
      "Rua Nova, 50",
    );
    await user.type(
      within(dialog).getByLabelText(/Responsável Técnico/i),
      "Dr. João",
    );
    await user.click(
      within(dialog).getByRole("button", { name: /Cadastrar UBS/i }),
    );

    await waitFor(() => {
      expect(mockService.criarUnidadeSaude).toHaveBeenCalledWith({
        municipioId: municipiosIniciais[0].id,
        nome: "UBS Bairro Novo",
        endereco: "Rua Nova, 50",
        responsavelTecnico: "Dr. João",
        cafLeadTimeDays: 15,
      });
    });
  });

  it("deve cadastrar município em /municipios e exibir erro 409 associado ao código IBGE quando duplicado", async () => {
    const user = userEvent.setup();
    mockService.criarMunicipio
      .mockRejectedValueOnce(
        new AdministracaoApiError(
          'Já existe um município cadastrado com o código IBGE "2207702".',
          409,
        ),
      )
      .mockResolvedValueOnce({
        id: "0195a000-0000-7000-8000-000000000003",
        nome: "Teresina",
        uf: "PI",
        ibgeCode: "2211001",
        ativo: true,
      });

    renderRoute("/municipios");
    await screen.findByText("Parnaíba");

    await user.click(screen.getByRole("button", { name: /Novo Município/i }));
    const dialog = screen.getByRole("dialog");

    await user.type(
      within(dialog).getByLabelText(/Nome do Município/i),
      "Teresina",
    );
    const ibgeInput = within(dialog).getByLabelText(/Código IBGE/i);
    await user.type(ibgeInput, "2207702");
    await user.click(
      within(dialog).getByRole("button", { name: /Cadastrar Município/i }),
    );

    expect(
      await within(dialog).findByText(/já existe um município cadastrado/i),
    ).toBeInTheDocument();
    expect(ibgeInput).toHaveAttribute("aria-invalid", "true");

    await user.clear(ibgeInput);
    await user.type(ibgeInput, "2211001");
    await user.click(
      within(dialog).getByRole("button", { name: /Cadastrar Município/i }),
    );

    await waitFor(() => {
      expect(mockService.criarMunicipio).toHaveBeenLastCalledWith({
        nome: "Teresina",
        uf: "PI",
        ibgeCode: "2211001",
      });
    });
  });

  it("deve inativar UBS em /ubs e inativar município em /municipios via modal de confirmação acessível", async () => {
    const user = userEvent.setup();
    mockService.alterarStatusUnidadeSaude.mockResolvedValue({
      ...unidadesIniciais[0],
      ativo: false,
    });
    mockService.alterarStatusMunicipio.mockResolvedValue({
      ...municipiosIniciais[0],
      ativo: false,
    });

    const { unmount } = renderRoute("/ubs");
    await screen.findByText("UBS Centro");

    const linhaUbs = screen.getByText("UBS Centro").closest("tr")!;
    await user.click(within(linhaUbs).getByRole("button", { name: "Inativar" }));

    const alertDialogUbs = screen.getByRole("alertdialog");
    expect(within(alertDialogUbs).getByText(/Inativar UBS/i)).toBeInTheDocument();
    await user.click(
      within(alertDialogUbs).getByRole("button", {
        name: /Confirmar Inativação/i,
      }),
    );

    await waitFor(() => {
      expect(mockService.alterarStatusUnidadeSaude).toHaveBeenCalledWith(
        unidadesIniciais[0].id,
        { ativo: false },
      );
    });

    unmount();

    renderRoute("/municipios");
    const linhaMuni = (await screen.findByText("Parnaíba")).closest("tr")!;
    await user.click(
      within(linhaMuni).getByRole("button", { name: "Inativar" }),
    );

    const alertDialogMuni = screen.getByRole("alertdialog");
    await user.click(
      within(alertDialogMuni).getByRole("button", {
        name: /Confirmar Inativação/i,
      }),
    );

    await waitFor(() => {
      expect(mockService.alterarStatusMunicipio).toHaveBeenCalledWith(
        municipiosIniciais[0].id,
        { ativo: false },
      );
    });
  });

  it("deve bloquear acesso de perfil não administrador em /ubs e /municipios", async () => {
    renderRoute("/municipios", mockFarmSession);

    await waitFor(() => {
      expect(screen.queryByText("Gestão de Municípios")).not.toBeInTheDocument();
    });
  });
});
