import { describe, it, expect, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import { PerfilCodigo } from "@farmaubs/shared";
import { renderWithProviders } from "../test/test-utils";
import { AccessDenied } from "./AccessDenied";

describe("AccessDenied — Página de Acesso Negado (403 / ADR-032 / WCAG 2.1 AA)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("deve renderizar container de alerta acessível com role='alert' e mensagem amigável", () => {
    renderWithProviders(<AccessDenied />);

    const alertBox = screen.getByRole("alert");
    expect(alertBox).toBeInTheDocument();
    expect(alertBox).toHaveAttribute("aria-live", "assertive");

    expect(
      screen.getByText(/acesso negado: seu perfil não possui permissão para acessar este recurso/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /acesso não autorizado/i })).toBeInTheDocument();
  });

  it("deve navegar para /dashboard ao clicar no botão 'Voltar ao Dashboard' para perfis operacionais", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/403" element={<AccessDenied />} />
        <Route path="/dashboard" element={<div>Painel Dashboard</div>} />
      </Routes>,
      { initialEntries: ["/403"] },
    );

    const botaoVoltar = screen.getByRole("button", {
      name: /voltar ao dashboard/i,
    });
    expect(botaoVoltar).toBeInTheDocument();

    await user.click(botaoVoltar);

    expect(screen.getByText("Painel Dashboard")).toBeInTheDocument();
  });

  it("deve exibir apenas o botão 'Voltar ao Início' redirecionando para /usuarios quando autenticado como Administrador", async () => {
    const user = userEvent.setup();

    localStorage.setItem("@FarmaUBS:token", "fake-admin-token");
    localStorage.setItem(
      "@FarmaUBS:expiresAt",
      new Date(Date.now() + 3600_000).toISOString(),
    );
    localStorage.setItem(
      "@FarmaUBS:usuario",
      JSON.stringify({
        id: "admin-1",
        nome: "Administrador Geral",
        email: "admin@farmaubs.dev",
        perfil: [PerfilCodigo.ADMINISTRADOR],
        perfilCodigo: PerfilCodigo.ADMINISTRADOR,
      }),
    );

    renderWithProviders(
      <Routes>
        <Route path="/403" element={<AccessDenied />} />
        <Route path="/usuarios" element={<div>Gestão de Usuários</div>} />
      </Routes>,
      { initialEntries: ["/403"] },
    );

    expect(screen.queryByRole("button", { name: /voltar ao dashboard/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /ir para o login/i })).not.toBeInTheDocument();

    const botaoInicio = screen.getByRole("button", {
      name: /voltar ao início/i,
    });
    await user.click(botaoInicio);

    expect(screen.getByText("Gestão de Usuários")).toBeInTheDocument();
  });
});
