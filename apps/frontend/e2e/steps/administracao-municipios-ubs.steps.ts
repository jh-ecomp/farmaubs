/**
 * [ADR-030 / ADR-032 / AC-32]: Passos Playwright BDD + WCAG 2.1 AA (Camada D)
 * para gestão de Municípios (/municipios), UBSs (/ubs) e proteção RBAC do Administrador.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import AxeBuilder from "@axe-core/playwright";
import {
  PerfilCodigo,
  type MunicipioDto,
  type UnidadeSaudeDto,
} from "@farmaubs/shared";

const { Given, When, Then } = createBdd();

const USUARIO_ADMIN_E2E = {
  id: "01950000-0000-7000-8000-000000000001",
  usuarioId: "01950000-0000-7000-8000-000000000001",
  nomeCompleto: "Administrador Geral E2E",
  nome: "Administrador Geral E2E",
  email: "admin.e2e@farmaubs.dev",
  perfilCodigo: PerfilCodigo.ADMINISTRADOR,
  perfil: [PerfilCodigo.ADMINISTRADOR],
  municipioId: "01950000-0000-7000-8000-000000000010",
  municipio_id: "01950000-0000-7000-8000-000000000010",
  unidadeIds: [],
  deveTrocarSenha: false,
};

const USUARIO_FARM_E2E = {
  id: "01950000-0000-7000-8000-000000000099",
  usuarioId: "01950000-0000-7000-8000-000000000099",
  nomeCompleto: "Dra. Maria Farmacêutica",
  nome: "Dra. Maria Farmacêutica",
  email: "farma.e2e@farmaubs.dev",
  perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
  perfil: [PerfilCodigo.FARMACEUTICO_RESPONSAVEL],
  municipioId: "01950000-0000-7000-8000-000000000010",
  municipio_id: "01950000-0000-7000-8000-000000000010",
  unidadeIds: ["01950000-0000-7000-8000-000000000101"],
  unidade_id: "01950000-0000-7000-8000-000000000101",
  deveTrocarSenha: false,
};

async function registrarMockAdministracao(
  page: Page,
  usuarioSessao: typeof USUARIO_ADMIN_E2E | typeof USUARIO_FARM_E2E,
) {
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

  const municipios: MunicipioDto[] = [
    {
      id: "01950000-0000-7000-8000-000000000010",
      nome: "Parnaíba",
      uf: "PI",
      ibgeCode: "2207702",
      ativo: true,
    },
  ];

  const unidades: UnidadeSaudeDto[] = [
    {
      id: "01950000-0000-7000-8000-000000000101",
      municipioId: "01950000-0000-7000-8000-000000000010",
      nome: "UBS Centro",
      endereco: "Av. São Sebastião, 100",
      responsavelTecnico: "Dra. Maria",
      cafLeadTimeDays: 15,
      ativo: true,
    },
  ];

  await page.route("**/api/v1/acesso/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "X-Session-Expires-At": expiresAt },
      body: JSON.stringify({ ...usuarioSessao, expiresAt }),
    });
  });

  await page.route("**/api/v1/usuarios*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
      }),
    });
  });

  await page.route(
    /\/api\/v1\/administracao\/municipios(\/.*)?(\?.*)?$/,
    async (route) => {
    const req = route.request();
    const method = req.method();
    const url = new URL(req.url());
    const pathname = url.pathname;

    if (method === "GET") {
      const incluirInativos = url.searchParams.get("incluirInativos") === "true";
      const lista = incluirInativos
        ? municipios
        : municipios.filter((m) => m.ativo !== false);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(lista),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as {
        nome: string;
        uf: string;
        ibgeCode: string;
      };
      if (municipios.some((m) => m.ibgeCode === body.ibgeCode)) {
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            message: `Já existe um município cadastrado com o código IBGE "${body.ibgeCode}".`,
          }),
        });
        return;
      }
      const novo: MunicipioDto = {
        id: `01950000-0000-7000-8000-0000000000${municipios.length + 20}`,
        nome: body.nome,
        uf: body.uf.toUpperCase(),
        ibgeCode: body.ibgeCode,
        ativo: true,
      };
      municipios.push(novo);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(novo),
      });
      return;
    }

    if (method === "PATCH" && pathname.endsWith("/status")) {
      const partes = pathname.split("/");
      const id = partes[partes.length - 2];
      const body = req.postDataJSON() as { ativo: boolean };
      const alvo = municipios.find((m) => m.id === id);
      if (!alvo) {
        await route.fulfill({ status: 404, body: "{}" });
        return;
      }
      alvo.ativo = body.ativo;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(alvo),
      });
      return;
    }

    if (method === "PATCH") {
      const id = pathname.split("/").pop();
      const body = req.postDataJSON() as Partial<MunicipioDto>;
      const alvo = municipios.find((m) => m.id === id);
      if (!alvo) {
        await route.fulfill({ status: 404, body: "{}" });
        return;
      }
      if (body.nome !== undefined) alvo.nome = body.nome;
      if (body.uf !== undefined) alvo.uf = body.uf.toUpperCase();
      if (body.ibgeCode !== undefined) alvo.ibgeCode = body.ibgeCode;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(alvo),
      });
      return;
    }

    await route.continue();
  });

  await page.route(
    /\/api\/v1\/administracao\/unidades-saude(\/.*)?(\?.*)?$/,
    async (route) => {
    const req = route.request();
    const method = req.method();
    const url = new URL(req.url());
    const pathname = url.pathname;

    if (method === "GET") {
      const municipioId = url.searchParams.get("municipioId");
      const incluirInativos = url.searchParams.get("incluirInativos") === "true";
      const lista = unidades.filter(
        (u) =>
          u.municipioId === municipioId &&
          (incluirInativos || u.ativo !== false),
      );
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(lista),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as {
        municipioId: string;
        nome: string;
        endereco?: string;
        responsavelTecnico?: string;
        cafLeadTimeDays?: number;
      };
      const nova: UnidadeSaudeDto = {
        id: `01950000-0000-7000-8000-000000000${unidades.length + 200}`,
        municipioId: body.municipioId,
        nome: body.nome,
        endereco: body.endereco ?? "",
        responsavelTecnico: body.responsavelTecnico ?? null,
        cafLeadTimeDays: body.cafLeadTimeDays ?? 15,
        ativo: true,
      };
      unidades.push(nova);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(nova),
      });
      return;
    }

    if (method === "PATCH" && pathname.endsWith("/status")) {
      const partes = pathname.split("/");
      const id = partes[partes.length - 2];
      const body = req.postDataJSON() as { ativo: boolean };
      const alvo = unidades.find((u) => u.id === id);
      if (!alvo) {
        await route.fulfill({ status: 404, body: "{}" });
        return;
      }
      alvo.ativo = body.ativo;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(alvo),
      });
      return;
    }

    if (method === "PATCH") {
      const id = pathname.split("/").pop();
      const body = req.postDataJSON() as Partial<UnidadeSaudeDto>;
      const alvo = unidades.find((u) => u.id === id);
      if (!alvo) {
        await route.fulfill({ status: 404, body: "{}" });
        return;
      }
      if (body.nome !== undefined) alvo.nome = body.nome;
      if (body.endereco !== undefined) alvo.endereco = body.endereco;
      if (body.responsavelTecnico !== undefined) {
        alvo.responsavelTecnico = body.responsavelTecnico;
      }
      if (body.cafLeadTimeDays !== undefined) {
        alvo.cafLeadTimeDays = body.cafLeadTimeDays;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(alvo),
      });
      return;
    }

    await route.continue();
  });

  await page.addInitScript(
    ({ user, exp }) => {
      localStorage.setItem("@FarmaUBS:token", "mock-e2e-token");
      localStorage.setItem("@FarmaUBS:expiresAt", exp);
      localStorage.setItem("@FarmaUBS:usuario", JSON.stringify(user));
    },
    { user: usuarioSessao, exp: expiresAt },
  );
}

Given(
  "que estou autenticado como Administrador com a API de administração operacional",
  async ({ page }) => {
    await registrarMockAdministracao(page, USUARIO_ADMIN_E2E);
  },
);

Given(
  "que estou autenticado como Farmacêutico Responsável com a API de administração operacional",
  async ({ page }) => {
    await registrarMockAdministracao(page, USUARIO_FARM_E2E);
  },
);

When("acesso a tela de municípios {string}", async ({ page }, rota: string) => {
  await page.goto(rota);
  await expect(
    page.getByRole("heading", { name: /Gestão de Municípios/i }),
  ).toBeVisible();
});

When("acesso a tela de UBSs {string}", async ({ page }, rota: string) => {
  await page.goto(rota);
  await expect(
    page.getByRole("heading", { name: /Unidades Básicas de Saúde/i }),
  ).toBeVisible();
});

When(
  "tento navegar diretamente para {string}",
  async ({ page }, rota: string) => {
    await page.goto(rota);
  },
);

Then(
  "a listagem de municípios exibe {string} com status {string}",
  async ({ page }, nome: string, status: string) => {
    const row = page.locator("tr", { hasText: nome });
    await expect(row).toBeVisible();
    await expect(row.getByText(status)).toBeVisible();
  },
);

When(
  "cadastro um novo município {string} com UF {string} e código IBGE {string}",
  async ({ page }, nome: string, uf: string, ibge: string) => {
    await page.getByRole("button", { name: /Novo Município/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Nome do Município/i).fill(nome);
    await dialog.getByLabel(/^UF/i).selectOption(uf);
    await dialog.getByLabel(/Código IBGE/i).fill(ibge);
    await dialog.getByRole("button", { name: /Cadastrar Município/i }).click();
    await expect(dialog).toBeHidden();
  },
);

Then(
  "o município {string} passa a constar na tabela de municípios",
  async ({ page }, nome: string) => {
    await expect(page.locator("tr", { hasText: nome })).toBeVisible();
  },
);

When(
  "edito o município {string} alterando o nome para {string}",
  async ({ page }, nomeAtual: string, novoNome: string) => {
    const row = page.locator("tr", { hasText: nomeAtual });
    await row.getByRole("button", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Nome do Município/i).fill(novoNome);
    await dialog.getByRole("button", { name: /Salvar Alterações/i }).click();
    await expect(dialog).toBeHidden();
  },
);

Then(
  "o município {string} é exibido na tabela",
  async ({ page }, nome: string) => {
    await expect(page.locator("tr", { hasText: nome })).toBeVisible();
  },
);

When(
  "inativo e depois reativo o município {string} pelo modal de confirmação",
  async ({ page }, nome: string) => {
    const row = page.locator("tr", { hasText: nome });
    await row.getByRole("button", { name: "Inativar" }).click();
    const alertDialog1 = page.getByRole("alertdialog");
    await alertDialog1
      .getByRole("button", { name: /Confirmar Inativação/i })
      .click();
    await expect(alertDialog1).toBeHidden();
    await expect(row.getByText("Inativo")).toBeVisible();

    await row.getByRole("button", { name: "Reativar" }).click();
    const alertDialog2 = page.getByRole("alertdialog");
    await alertDialog2
      .getByRole("button", { name: /Confirmar Reativação/i })
      .click();
    await expect(alertDialog2).toBeHidden();
  },
);

Then(
  "o município {string} volta a exibir o status {string}",
  async ({ page }, nome: string, status: string) => {
    const row = page.locator("tr", { hasText: nome });
    await expect(row.getByText(status)).toBeVisible();
  },
);

Then(
  "a listagem de UBSs exibe {string} com prazo {string}",
  async ({ page }, nome: string, prazo: string) => {
    const row = page.locator("tr", { hasText: nome });
    await expect(row).toBeVisible();
    await expect(row.getByText(prazo)).toBeVisible();
  },
);

When(
  "cadastro uma nova UBS {string} no município selecionado com endereço {string} e responsável {string}",
  async ({ page }, nome: string, endereco: string, responsavel: string) => {
    await page.getByRole("button", { name: /Nova UBS/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel(/Prazo médio CAF/i)).toHaveValue("15");
    await dialog.getByLabel(/Nome da UBS/i).fill(nome);
    await dialog.getByLabel(/Endereço/i).fill(endereco);
    await dialog.getByLabel(/Responsável Técnico/i).fill(responsavel);
    await dialog.getByRole("button", { name: /Cadastrar UBS/i }).click();
    await expect(dialog).toBeHidden();
  },
);

Then(
  "a unidade {string} passa a constar na tabela de UBSs",
  async ({ page }, nome: string) => {
    await expect(page.locator("tr", { hasText: nome })).toBeVisible();
  },
);

When(
  "edito a unidade {string} alterando o prazo da CAF para {string} dias",
  async ({ page }, nome: string, prazo: string) => {
    const row = page.locator("tr", { hasText: nome });
    await row.getByRole("button", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Prazo médio CAF/i).fill(prazo);
    await dialog.getByRole("button", { name: /Salvar Alterações/i }).click();
    await expect(dialog).toBeHidden();
  },
);

Then(
  "a tabela exibe {string} para {string}",
  async ({ page }, prazo: string, nome: string) => {
    const row = page.locator("tr", { hasText: nome });
    await expect(row.getByText(prazo)).toBeVisible();
  },
);

When(
  "inativo e depois reativo a unidade {string} pelo modal de confirmação",
  async ({ page }, nome: string) => {
    const row = page.locator("tr", { hasText: nome });
    await row.getByRole("button", { name: "Inativar" }).click();
    const alertDialog1 = page.getByRole("alertdialog");
    await alertDialog1
      .getByRole("button", { name: /Confirmar Inativação/i })
      .click();
    await expect(alertDialog1).toBeHidden();
    await expect(row.getByText("Inativo")).toBeVisible();

    await row.getByRole("button", { name: "Reativar" }).click();
    const alertDialog2 = page.getByRole("alertdialog");
    await alertDialog2
      .getByRole("button", { name: /Confirmar Reativação/i })
      .click();
    await expect(alertDialog2).toBeHidden();
  },
);

Then(
  "a unidade {string} volta a exibir o status {string}",
  async ({ page }, nome: string, status: string) => {
    const row = page.locator("tr", { hasText: nome });
    await expect(row.getByText(status)).toBeVisible();
  },
);

Then(
  "a página de administração atende às regras de acessibilidade WCAG 2.1 AA",
  async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const criticas = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(criticas).toEqual([]);
  },
);

Then(
  "sou redirecionado para a página de acesso negado {string}",
  async ({ page }, rota: string) => {
    await expect(page).toHaveURL(new RegExp(rota));
    await expect(
      page.getByRole("heading", { name: /Acesso Não Autorizado/i }),
    ).toBeVisible();
  },
);

Then(
  "a tela 403 exibe apenas o botão {string} que redireciona para {string}",
  async ({ page }, textoBotao: string, destino: string) => {
    await expect(
      page.getByRole("button", { name: /Voltar ao Dashboard/i }),
    ).toBeHidden();
    await expect(
      page.getByRole("button", { name: /Ir para o Login/i }),
    ).toBeHidden();

    const btn = page.getByRole("button", { name: textoBotao });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page).toHaveURL(new RegExp(destino));
  },
);
