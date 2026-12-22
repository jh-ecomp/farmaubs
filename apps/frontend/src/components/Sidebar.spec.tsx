import { describe, it, expect, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { PerfilCodigo } from "@farmaubs/shared";
import { renderWithProviders } from "../test/test-utils";
import { Sidebar } from "./Sidebar";

describe("Sidebar — Renderização Dinâmica de Menu por Perfil RBAC (NF009 / ADR-006 / WCAG 2.1 AA)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  const setupUserSession = (perfilCodigo: PerfilCodigo) => {
    localStorage.setItem("@FarmaUBS:token", "fake-token");
    localStorage.setItem(
      "@FarmaUBS:usuario",
      JSON.stringify({
        id: "usr-test",
        nome: "Usuário Teste",
        email: "teste@ubs.gov.br",
        perfil: [perfilCodigo],
        perfilCodigo: perfilCodigo,
        deveTrocarSenha: false,
      }),
    );
    localStorage.setItem(
      "@FarmaUBS:expiresAt",
      new Date(Date.now() + 3600_000).toISOString(),
    );
  };

  it("Cenário: Farmacêutico Residente enxerga rotas operacionais e NÃO tem rotas de gestão no DOM", () => {
    setupUserSession(PerfilCodigo.FARMACEUTICO_RESIDENTE);

    renderWithProviders(<Sidebar />, { initialEntries: ["/dashboard"] });

    // Rotas autorizadas presentes
    expect(screen.getByRole("link", { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /recebimento/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^estoque$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /dispensas/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /inventário/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /alertas/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /indicadores/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /relatórios/i })).toBeInTheDocument();

    // Rotas restritas NÃO devem existir no DOM
    expect(screen.queryByRole("link", { name: /auditoria/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /gestão de usuários/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /gestão de ubs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /municípios/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /parâmetros/i })).not.toBeInTheDocument();
  });

  it("Cenário: Farmacêutico Responsável enxerga Relatórios e Parâmetros, mas NÃO Gestão de Usuários, UBS ou Municípios", () => {
    setupUserSession(PerfilCodigo.FARMACEUTICO_RESPONSAVEL);

    renderWithProviders(<Sidebar />, { initialEntries: ["/estoque"] });

    expect(screen.getByRole("link", { name: /relatórios/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /parâmetros/i })).toBeInTheDocument();

    expect(screen.queryByRole("link", { name: /gestão de usuários/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /gestão de ubs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /municípios/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /auditoria/i })).not.toBeInTheDocument();
  });

  it("Cenário: Gerente enxerga Auditoria e Relatórios, mas NÃO Gestão de Usuários, UBS ou Municípios", () => {
    setupUserSession(PerfilCodigo.GERENTE);

    renderWithProviders(<Sidebar />, { initialEntries: ["/dashboard"] });

    expect(screen.getByRole("link", { name: /auditoria/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /relatórios/i })).toBeInTheDocument();

    expect(screen.queryByRole("link", { name: /gestão de usuários/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /gestão de ubs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /municípios/i })).not.toBeInTheDocument();
  });

  it("Cenário: Administrador enxerga APENAS Gestão de Usuários, Gestão de UBS, Municípios e Auditoria", () => {
    setupUserSession(PerfilCodigo.ADMINISTRADOR);

    renderWithProviders(<Sidebar />, { initialEntries: ["/usuarios"] });

    // Rotas administrativas visíveis
    expect(screen.getByRole("link", { name: /gestão de usuários/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /gestão de ubs/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /municípios/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /auditoria/i })).toBeInTheDocument();

    // Rotas operacionais de farmácia NÃO devem existir no DOM do Administrador
    expect(screen.queryByRole("link", { name: /dashboard/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /recebimento/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^estoque$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /dispensas/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /inventário/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /alertas/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /indicadores/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /relatórios/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /parâmetros/i })).not.toBeInTheDocument();
  });

  it("deve aplicar aria-current='page' exclusivamente no link correspondente à rota atual", () => {
    setupUserSession(PerfilCodigo.FARMACEUTICO_RESPONSAVEL);

    renderWithProviders(<Sidebar />, { initialEntries: ["/estoque"] });

    const linkEstoque = screen.getByRole("link", { name: /^estoque$/i });
    const linkRecebimento = screen.getByRole("link", { name: /recebimento/i });
    const linkDashboard = screen.getByRole("link", { name: /dashboard/i });

    expect(linkEstoque).toHaveAttribute("aria-current", "page");
    expect(linkRecebimento).not.toHaveAttribute("aria-current");
    expect(linkDashboard).not.toHaveAttribute("aria-current");
  });

  it("exibe apenas a logomarca FarmaUBS no topo sem texto hardcoded de Parnaíba ou rodapé da Secretaria Municipal", () => {
    setupUserSession(PerfilCodigo.FARMACEUTICO_RESPONSAVEL);

    renderWithProviders(<Sidebar />, { initialEntries: ["/dispensas"] });

    expect(screen.getByAltText("FarmaUBS")).toBeInTheDocument();
    expect(screen.queryByText(/Parnaíba/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Secretaria Municipal de Saúde/i),
    ).not.toBeInTheDocument();
  });

  it("oculta módulos futuros (<EmDesenvolvimento />) quando showFutureModules=false (RL-07)", () => {
    setupUserSession(PerfilCodigo.FARMACEUTICO_RESPONSAVEL);

    renderWithProviders(<Sidebar showFutureModules={false} />, {
      initialEntries: ["/dashboard"],
    });

    // Módulos entregues permanecem visíveis
    expect(screen.getByRole("link", { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /recebimento/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /dispensas/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /alertas/i })).toBeInTheDocument();

    // Módulos de incrementos futuros ficam ocultos
    expect(screen.queryByRole("link", { name: /indicadores/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /relatórios/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /parâmetros/i })).not.toBeInTheDocument();
  });
});
