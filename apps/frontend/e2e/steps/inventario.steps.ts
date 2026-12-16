/**
 * [ADR-030 / ADR-032 / IN-05 a IN-09]: Definições de passos BDD (Gherkin pt-BR) para o módulo de Inventário Mensal.
 * Cobre tanto a Modalidade 1 (Teste de Sistema de Frontend com page.route, page.clock e context.setOffline)
 * quanto a Modalidade 2 (Jornada E2E Full-Stack integrada ao servidor HTTP de API).
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import AxeBuilder from "@axe-core/playwright";
import {
  PerfilCodigo,
  calcularDivergencia,
  calcularProgressoInventario,
  validarJustificativaDivergencia,
  type AtaInventarioDetalhadaResponseDto,
  type CicloAtivoResponseDto,
  type CicloHistoricoItemDto,
  type InventarioItemContagemDto,
  type SalvarContagemItemInputDto,
  type SincronizarContagensLoteInputDto,
} from "@farmaubs/shared";

const { Given, When, Then } = createBdd();

const USUARIO_FARMACEUTICO_INV = {
  id: "01950000-0000-7000-8000-000000000099",
  usuarioId: "01950000-0000-7000-8000-000000000099",
  nomeCompleto: "Dra. Maria das Graças (Farmacêutica UBS Centro)",
  nome: "Dra. Maria das Graças (Farmacêutica UBS Centro)",
  email: "farma.parnaiba@farmaubs.dev",
  perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
  perfil: [PerfilCodigo.FARMACEUTICO_RESPONSAVEL],
  municipioId: "01950000-0000-7000-8000-000000000010",
  municipio_id: "01950000-0000-7000-8000-000000000010",
  unidadeIds: ["01950000-0000-7000-8000-000000000001"],
  unidade_id: "01950000-0000-7000-8000-000000000001",
  deveTrocarSenha: false,
};

const UBS_ID_MOCK = "01950000-0000-7000-8000-000000000001";

interface EstadoMockInventario {
  cicloAtivo: CicloAtivoResponseDto | null;
  itens: InventarioItemContagemDto[];
  historico: CicloHistoricoItemDto[];
  atas: Record<string, AtaInventarioDetalhadaResponseDto>;
}

let ultimoDownloadInventarioFilename = "";

/**
 * Configura sessão autenticada e interceptadores `page.route` completos para o módulo de Inventário.
 */
async function configurarMocksSistemaInventario(
  page: Page,
  estado: EstadoMockInventario,
): Promise<void> {
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

  await page.addInitScript(
    ({ user, exp }) => {
      localStorage.setItem("@FarmaUBS:usuario", JSON.stringify(user));
      localStorage.setItem("@FarmaUBS:expiresAt", exp);
      localStorage.setItem("@FarmaUBS:ttlSeconds", "3600");
      localStorage.setItem("@FarmaUBS:warningSeconds", "300");
    },
    { user: USUARIO_FARMACEUTICO_INV, exp: expiresAt },
  );

  await page.route("**/api/v1/acesso/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "X-Session-Expires-At": expiresAt },
      body: JSON.stringify({ ...USUARIO_FARMACEUTICO_INV, expiresAt }),
    });
  });

  const atualizarResumoCiclo = () => {
    if (!estado.cicloAtivo) return;
    const conferidos = estado.itens.filter(
      (i) => i.quantidadeFisica !== null && i.quantidadeFisica !== undefined,
    ).length;
    const divergentes = estado.itens.filter(
      (i) => i.divergencia !== null && i.divergencia !== 0,
    ).length;
    estado.cicloAtivo = {
      ...estado.cicloAtivo,
      totalItens: estado.itens.length,
      itensConferidos: conferidos,
      percentualConcluido: calcularProgressoInventario(
        estado.itens.length,
        conferidos,
      ),
      totalDivergencias: divergentes,
    };
  };

  await page.route("**/api/v1/inventario/ciclos/ativo*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cicloAtivo: estado.cicloAtivo }),
    });
  });

  await page.route(
    "**/api/v1/inventario/ciclos/*/divergencias*",
    async (route) => {
      const cid = estado.cicloAtivo?.id ?? "ciclo-mock";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cicloId: cid,
          totalItens: estado.itens.length,
          totalConferidos: estado.itens.filter(
            (i) => i.quantidadeFisica !== null,
          ).length,
          totalConformes: estado.itens.filter((i) => i.situacao === "CONFORME")
            .length,
          totalDivergentes: estado.itens.filter(
            (i) => i.divergencia !== null && i.divergencia !== 0,
          ).length,
          totalPendentesJustificativa: estado.itens.filter(
            (i) => i.situacao === "PENDENTE_JUSTIFICATIVA",
          ).length,
          items: estado.itens,
        }),
      });
    },
  );

  await page.route(
    "**/api/v1/inventario/ciclos/*/contagens-lote",
    async (route) => {
      const body = JSON.parse(
        route.request().postData() ?? "{}",
      ) as SincronizarContagensLoteInputDto;
      const sincronizados: InventarioItemContagemDto[] = [];

      for (const entrada of body.itens ?? []) {
        const item = estado.itens.find((i) => i.id === entrada.itemId);
        if (!item) continue;
        const div = calcularDivergencia(
          item.quantidadeTeorica,
          entrada.quantidadeFisica,
        );
        const val = validarJustificativaDivergencia(
          div,
          entrada.motivoDivergencia,
          entrada.justificativaDivergencia,
          false,
        );
        item.quantidadeFisica = entrada.quantidadeFisica;
        item.divergencia = div;
        if (val.ok) {
          item.motivoDivergencia = val.motivoDivergencia;
          item.justificativaDivergencia = val.justificativaDivergencia;
        }
        item.situacao =
          div === 0
            ? "CONFORME"
            : item.motivoDivergencia && item.justificativaDivergencia
              ? "JUSTIFICADO"
              : "PENDENTE_JUSTIFICATIVA";
        sincronizados.push({ ...item });
      }

      atualizarResumoCiclo();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sincronizados: sincronizados.length,
          items: sincronizados,
        }),
      });
    },
  );

  await page.route(
    "**/api/v1/inventario/ciclos/*/itens/*/contagem",
    async (route) => {
      const url = new URL(route.request().url());
      const partes = url.pathname.split("/");
      const itemId = partes[partes.length - 2];
      const body = JSON.parse(
        route.request().postData() ?? "{}",
      ) as SalvarContagemItemInputDto;

      const item = estado.itens.find((i) => i.id === itemId);
      if (!item) {
        await route.fulfill({ status: 404, body: "{}" });
        return;
      }

      const div = calcularDivergencia(
        item.quantidadeTeorica,
        body.quantidadeFisica,
      );
      const val = validarJustificativaDivergencia(
        div,
        body.motivoDivergencia,
        body.justificativaDivergencia,
        true,
      );
      if (!val.ok) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ message: val.message }),
        });
        return;
      }

      item.quantidadeFisica = body.quantidadeFisica;
      item.divergencia = div;
      item.motivoDivergencia = val.motivoDivergencia;
      item.justificativaDivergencia = val.justificativaDivergencia;
      item.situacao = div === 0 ? "CONFORME" : "JUSTIFICADO";
      atualizarResumoCiclo();

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(item),
      });
    },
  );

  await page.route("**/api/v1/inventario/ciclos/*/cancelar", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as {
      motivoCancelamento?: string;
    };
    const cancelado: CicloHistoricoItemDto = {
      id: estado.cicloAtivo?.id ?? "ciclo-cancelado",
      ubsId: UBS_ID_MOCK,
      numeroCiclo: estado.cicloAtivo?.numeroCiclo ?? "INV-2026-0004",
      status: "CANCELADO",
      iniciadoEm: new Date().toISOString(),
      homologadoEm: null,
      observacoesAbertura: null,
      motivoCancelamento: body.motivoCancelamento ?? "",
      abertoPor: {
        id: USUARIO_FARMACEUTICO_INV.id,
        nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
      },
      homologadoPor: null,
      totalItens: estado.itens.length,
      itensConferidos: 0,
      percentualConcluido: 0,
      totalDivergencias: 0,
    };
    estado.historico.unshift(cancelado);
    estado.cicloAtivo = null;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(cancelado),
    });
  });

  await page.route("**/api/v1/inventario/ciclos/*/homologar", async (route) => {
    const cid = estado.cicloAtivo?.id ?? "ciclo-0004";
    const numeroCiclo = estado.cicloAtivo?.numeroCiclo ?? "INV-2026-0004";
    const numeroAta = numeroCiclo.replace("INV-", "ATA-INV-");
    const hash =
      "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
    const divergentes = estado.itens.filter(
      (i) => i.divergencia !== null && i.divergencia !== 0,
    );

    estado.atas[cid] = {
      id: `ata-${cid}`,
      cicloId: cid,
      numeroCiclo,
      numeroAta,
      dataEmissao: new Date().toISOString(),
      hashIntegridade: hash,
      ubs: {
        nome: "UBS Centro — Parnaíba/PI",
        endereco: "Av. Presidente Vargas",
        cnes: "2345678",
        municipio: "Parnaíba - PI",
      },
      farmaceuticoResponsavel: {
        id: USUARIO_FARMACEUTICO_INV.id,
        nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        email: USUARIO_FARMACEUTICO_INV.email,
        crf: "CRF-PI 4512",
      },
      resumo: {
        totalItens: estado.itens.length,
        totalConformes: estado.itens.length - divergentes.length,
        totalDivergentes: divergentes.length,
        totalUnidadesSobra: 0,
        totalUnidadesFalta: 5,
        saldoFisicoTotal: estado.itens.reduce(
          (s, i) => s + (i.quantidadeFisica ?? 0),
          0,
        ),
      },
      itensDivergentes: divergentes.map((d) => ({
        medicamento: d.medicamento,
        lote: d.numeroLote,
        fabricante: "Farmanguinhos / SUS",
        quantidadeTeorica: d.quantidadeTeorica,
        quantidadeFisica: d.quantidadeFisica ?? 0,
        divergencia: d.divergencia ?? 0,
        motivo: d.motivoDivergencia ?? "OUTROS",
        justificativa: d.justificativaDivergencia ?? "",
      })),
      termoDeclaracao:
        "Declaro para fins de auditoria sanitária municipal a veracidade das contagens físicas.",
    };

    estado.historico.unshift({
      id: cid,
      ubsId: UBS_ID_MOCK,
      numeroCiclo,
      status: "HOMOLOGADO",
      iniciadoEm: new Date().toISOString(),
      homologadoEm: new Date().toISOString(),
      observacoesAbertura: null,
      motivoCancelamento: null,
      abertoPor: {
        id: USUARIO_FARMACEUTICO_INV.id,
        nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
      },
      homologadoPor: {
        id: USUARIO_FARMACEUTICO_INV.id,
        nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
      },
      totalItens: estado.itens.length,
      itensConferidos: estado.itens.length,
      percentualConcluido: 100,
      totalDivergencias: divergentes.length,
    });
    estado.cicloAtivo = null;

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cicloId: cid,
        numeroCiclo,
        status: "HOMOLOGADO",
        homologadoEm: new Date().toISOString(),
        ata: {
          id: `ata-${cid}`,
          numeroAta,
          hashIntegridade: hash,
          totalItensConferidos: estado.itens.length,
          totalItensComDivergencia: divergentes.length,
          totalUnidadesSobra: 0,
          totalUnidadesFalta: 5,
        },
      }),
    });
  });

  await page.route("**/api/v1/inventario/ciclos/*/ata", async (route) => {
    const url = new URL(route.request().url());
    const partes = url.pathname.split("/");
    const cid = partes[partes.length - 2];
    const ata = estado.atas[cid] ?? Object.values(estado.atas)[0];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(ata),
    });
  });

  await page.route(
    "**/api/v1/inventario/ciclos/*/exportar-xlsx*",
    async (route) => {
      const buffer = Buffer.from("504b0304140000000800", "hex");
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition":
            'attachment; filename="inventario_mensal_INV-2026-0004.xlsx"',
        },
        body: buffer,
      });
    },
  );

  await page.route("**/api/v1/inventario/ciclos*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname !== "/api/v1/inventario/ciclos") {
      await route.fallback();
      return;
    }

    if (req.method() === "POST") {
      const novoCicloId = "01950000-0000-7000-8000-000000000777";
      estado.itens = estado.itens.map((it) => ({
        ...it,
        cicloId: novoCicloId,
        quantidadeFisica: null,
        divergencia: null,
        motivoDivergencia: null,
        justificativaDivergencia: null,
        situacao: "NAO_CONFERIDO",
      }));
      estado.cicloAtivo = {
        id: novoCicloId,
        ubsId: UBS_ID_MOCK,
        numeroCiclo: "INV-2026-0005",
        status: "EM_ANDAMENTO",
        iniciadoEm: new Date().toISOString(),
        observacoesAbertura: null,
        abertoPor: {
          id: USUARIO_FARMACEUTICO_INV.id,
          nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        },
        totalItens: estado.itens.length,
        itensConferidos: 0,
        percentualConcluido: 0,
        totalDivergencias: 0,
      };
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(estado.cicloAtivo),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: estado.historico,
        total: estado.historico.length,
        page: 1,
        limit: 10,
      }),
    });
  });
}

function criarItensPadraoMock(cicloId: string): InventarioItemContagemDto[] {
  return [
    {
      id: "01950000-0000-7000-8000-000000000801",
      cicloId,
      produtoId: "prod-dip",
      loteId: "lote-dip-1",
      medicamento: "Dipirona Sódica 500mg",
      principioAtivo: "Dipirona Sódica",
      apresentacao: "500mg Comprimido",
      numeroLote: "LT-DIP-01",
      dataValidade: "2027-08-20",
      quantidadeTeorica: 50,
      quantidadeFisica: 50,
      divergencia: 0,
      motivoDivergencia: null,
      justificativaDivergencia: null,
      situacao: "CONFORME",
      conferidoPorId: USUARIO_FARMACEUTICO_INV.id,
      conferidoEm: "2026-12-04T10:00:00.000Z",
    },
    {
      id: "01950000-0000-7000-8000-000000000802",
      cicloId,
      produtoId: "prod-amx",
      loteId: "lote-amx-2",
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
  ];
}

// ===========================================================================
// CENÁRIO 1 — VISÃO GERAL, BARRA DE PROGRESSO, WCAG E ABERTURA DE NOVO CICLO
// ===========================================================================

Given(
  "que as APIs do módulo de inventário mensal estão operacionais com um ciclo ativo em 50% de progresso",
  async ({ page }) => {
    const cicloId = "01950000-0000-7000-8000-000000000704";
    await configurarMocksSistemaInventario(page, {
      cicloAtivo: {
        id: cicloId,
        ubsId: UBS_ID_MOCK,
        numeroCiclo: "INV-2026-0004",
        status: "EM_ANDAMENTO",
        iniciadoEm: "2026-12-04T09:00:00.000Z",
        observacoesAbertura: "Conferência ordinária mensal",
        abertoPor: {
          id: USUARIO_FARMACEUTICO_INV.id,
          nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        },
        totalItens: 2,
        itensConferidos: 1,
        percentualConcluido: 50,
        totalDivergencias: 0,
      },
      itens: criarItensPadraoMock(cicloId),
      historico: [],
      atas: {},
    });
  },
);

When(
  "o farmacêutico acessar a página de inventário mensal da UBS",
  async ({ page }) => {
    await page.goto("/inventario");
    await expect(
      page.getByRole("heading", { name: /Inventário Mensal de Medicamentos/i }),
    ).toBeVisible();
  },
);

Then(
  "o card superior de inventário deve exibir a barra de progresso preenchida em 50% e desabilitar o botão de novo ciclo",
  async ({ page }) => {
    const progressbar = page.getByTestId("progressbar-ciclo-ativo");
    await expect(progressbar).toBeVisible();
    await expect(progressbar).toHaveAttribute("aria-valuenow", "50");
    await expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    await expect(progressbar).toHaveAttribute("aria-valuemax", "100");
    await expect(
      page.getByTestId("btn-iniciar-novo-inventario"),
    ).toBeDisabled();
    await expect(page.getByTestId("btn-continuar-contagem")).toBeVisible();
  },
);

Then(
  "a tela de inventário mensal não deve apresentar violações críticas de acessibilidade WCAG 2.1 AA",
  async ({ page }) => {
    const resultadoAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const criticas = resultadoAxe.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(criticas).toEqual([]);
  },
);

When(
  "o farmacêutico cancelar o ciclo ativo justificando {string} e iniciar um novo ciclo mensal",
  async ({ page }, motivo: string) => {
    await page.getByTestId("btn-cancelar-ciclo").click();
    await page
      .getByLabel(/Motivo do cancelamento/i)
      .fill(motivo);
    await page.getByTestId("btn-confirmar-cancelar-ciclo").click();

    await expect(
      page.getByTestId("btn-iniciar-novo-inventario"),
    ).toBeEnabled();
    await page.getByTestId("btn-iniciar-novo-inventario").click();
    await page.getByTestId("btn-confirmar-iniciar-ciclo").click();
  },
);

Then(
  "a bancada de contagem física do novo ciclo deve ser aberta pronta para conferência",
  async ({ page }) => {
    await expect(page.getByTestId("secao-contagem-fisica")).toBeVisible();
    await expect(page.getByTestId("linha-contagem-LT-DIP-01")).toBeVisible();
  },
);

// ===========================================================================
// CENÁRIO 2 — AUTOSAVE (PAGE.CLOCK), FILTRO DE PENDENTES E SETOFFLINE
// ===========================================================================

Given(
  "que as APIs de inventário estão prontas com relógio controlado na bancada de contagem do ciclo ativo",
  async ({ page }) => {
    await page.clock.install();
    const cicloId = "01950000-0000-7000-8000-000000000704";
    const itensIniciais = criarItensPadraoMock(cicloId).map((it) => ({
      ...it,
      quantidadeFisica: null,
      divergencia: null,
      situacao: "NAO_CONFERIDO" as const,
    }));

    await configurarMocksSistemaInventario(page, {
      cicloAtivo: {
        id: cicloId,
        ubsId: UBS_ID_MOCK,
        numeroCiclo: "INV-2026-0004",
        status: "EM_ANDAMENTO",
        iniciadoEm: "2026-12-04T09:00:00.000Z",
        observacoesAbertura: null,
        abertoPor: {
          id: USUARIO_FARMACEUTICO_INV.id,
          nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        },
        totalItens: 2,
        itensConferidos: 0,
        percentualConcluido: 0,
        totalDivergencias: 0,
      },
      itens: itensIniciais,
      historico: [],
      atas: {},
    });

    await page.goto("/inventario");
    await page.getByTestId("btn-continuar-contagem").click();
    await expect(page.getByTestId("secao-contagem-fisica")).toBeVisible();
  },
);

When(
  "ele digitar a quantidade física {string} para o lote {string} e o relógio do inventário avançar 1 segundo",
  async ({ page }, qtd: string, lote: string) => {
    const input = page.getByTestId(`input-contagem-${lote}`);
    await input.fill(qtd);
    await expect(
      page.getByTestId("indicador-autosave-inventario"),
    ).toContainText(/Salvando alterações/i);
    await page.clock.runFor(1100);
  },
);

Then(
  "o indicador de sincronização do inventário deve confirmar {string}",
  async ({ page }, textoEsperado: string) => {
    await expect(
      page.getByTestId("indicador-autosave-inventario"),
    ).toContainText(textoEsperado);
  },
);

When(
  "ele filtrar a bancada de contagem por {string}",
  async ({ page }, nomeFiltro: string) => {
    await page
      .getByRole("button", { name: new RegExp(nomeFiltro, "i") })
      .click();
  },
);

Then(
  "apenas o lote pendente {string} deve permanecer listado na bancada de contagem",
  async ({ page }, lotePendente: string) => {
    await expect(
      page.getByTestId(`linha-contagem-${lotePendente}`),
    ).toBeVisible();
    await expect(page.getByTestId("linha-contagem-LT-DIP-01")).toHaveCount(0);
  },
);

When(
  "a conexão do navegador ficar temporariamente offline no inventário e ele digitar {string} no lote {string}",
  async ({ page, context }, qtd: string, lote: string) => {
    await context.setOffline(true);
    await page.getByTestId(`input-contagem-${lote}`).fill(qtd);
  },
);

Then(
  "o valor {string} deve permanecer retido na tela com aviso de sincronização pendente até a reconexão",
  async ({ page }, qtdEsperada: string) => {
    // Filtro "Todos" garante visualização do item mesmo após ser preenchido localmente
    await page.getByRole("button", { name: /^Todos/i }).click();
    await expect(page.getByTestId("input-contagem-LT-AMX-02")).toHaveValue(
      qtdEsperada,
    );
    await expect(
      page.getByTestId("indicador-autosave-inventario"),
    ).toContainText(/Sincronização pendente/i);
  },
);

When(
  "a conexão do navegador for restabelecida na bancada de inventário",
  async ({ context }) => {
    await context.setOffline(false);
  },
);

Then(
  "o rascunho retido deve ser sincronizado automaticamente exibindo {string}",
  async ({ page }, mensagemEsperada: string) => {
    await expect(
      page.getByTestId("indicador-autosave-inventario"),
    ).toContainText(mensagemEsperada);
  },
);

// ===========================================================================
// CENÁRIO 3 — MAPA DE CONCILIAÇÃO E REGRA ESTRITA DO MOTIVO "OUTROS" (IN-07)
// ===========================================================================

Given(
  "que o ciclo ativo de inventário possui divergências nos lotes {string} e {string} no mapa de conciliação",
  async ({ page }, _lote1: string, _lote2: string) => {
    const cicloId = "01950000-0000-7000-8000-000000000704";
    const itensDivergentes: InventarioItemContagemDto[] = [
      {
        id: "01950000-0000-7000-8000-000000000801",
        cicloId,
        produtoId: "prod-dip",
        loteId: "lote-dip-1",
        medicamento: "Dipirona Sódica 500mg",
        principioAtivo: "Dipirona Sódica",
        apresentacao: "500mg Comprimido",
        numeroLote: "LT-DIP-01",
        dataValidade: "2027-08-20",
        quantidadeTeorica: 50,
        quantidadeFisica: 48,
        divergencia: -2,
        motivoDivergencia: null,
        justificativaDivergencia: null,
        situacao: "PENDENTE_JUSTIFICATIVA",
        conferidoPorId: USUARIO_FARMACEUTICO_INV.id,
        conferidoEm: "2026-12-04T10:00:00.000Z",
      },
      {
        id: "01950000-0000-7000-8000-000000000802",
        cicloId,
        produtoId: "prod-amx",
        loteId: "lote-amx-2",
        medicamento: "Amoxicilina 500mg",
        principioAtivo: "Amoxicilina",
        apresentacao: "500mg Cápsula",
        numeroLote: "LT-AMX-02",
        dataValidade: "2027-06-15",
        quantidadeTeorica: 20,
        quantidadeFisica: 10,
        divergencia: -10,
        motivoDivergencia: null,
        justificativaDivergencia: null,
        situacao: "PENDENTE_JUSTIFICATIVA",
        conferidoPorId: USUARIO_FARMACEUTICO_INV.id,
        conferidoEm: "2026-12-04T10:05:00.000Z",
      },
    ];

    await configurarMocksSistemaInventario(page, {
      cicloAtivo: {
        id: cicloId,
        ubsId: UBS_ID_MOCK,
        numeroCiclo: "INV-2026-0004",
        status: "EM_ANDAMENTO",
        iniciadoEm: "2026-12-04T09:00:00.000Z",
        observacoesAbertura: null,
        abertoPor: {
          id: USUARIO_FARMACEUTICO_INV.id,
          nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        },
        totalItens: 2,
        itensConferidos: 2,
        percentualConcluido: 100,
        totalDivergencias: 2,
      },
      itens: itensDivergentes,
      historico: [],
      atas: {},
    });

    await page.goto("/inventario");
    await page.getByTestId("btn-abrir-conciliacao-card").click();
    await expect(page.getByTestId("secao-mapa-conciliacao")).toBeVisible();
  },
);

When(
  "o farmacêutico selecionar o motivo sanitário {string} no lote {string} e digitar apenas {string}",
  async ({ page }, rotuloMotivo: string, lote: string, textoCurto: string) => {
    await page
      .getByTestId(`select-motivo-${lote}`)
      .selectOption({ label: rotuloMotivo });
    await page.getByTestId(`textarea-justificativa-${lote}`).fill(textoCurto);
  },
);

Then(
  "a linha do lote {string} deve exibir o aviso de mínimo de 15 caracteres e manter a homologação bloqueada",
  async ({ page }, lote: string) => {
    const linha = page.getByTestId(`linha-conciliacao-${lote}`);
    await expect(linha).toContainText(/mínimo de 15 caracteres/i);
    await expect(page.getByTestId(`status-conciliacao-${lote}`)).toContainText(
      /Pendente/i,
    );
    await expect(page.getByTestId("btn-abrir-homologacao")).toBeDisabled();
  },
);

When(
  "ele preencher a justificativa detalhada {string} no lote {string}",
  async ({ page }, textoCompleto: string, lote: string) => {
    await page
      .getByTestId(`textarea-justificativa-${lote}`)
      .fill(textoCompleto);
  },
);

When(
  "selecionar o motivo sanitário {string} no lote {string}",
  async ({ page }, rotuloMotivo: string, lote: string) => {
    await page
      .getByTestId(`select-motivo-${lote}`)
      .selectOption({ label: rotuloMotivo });
  },
);

Then(
  "todas as divergências do mapa devem constar como justificadas habilitando o botão {string}",
  async ({ page }, _textoBotao: string) => {
    await expect(
      page.getByTestId("status-conciliacao-LT-AMX-02"),
    ).toContainText(/Justificada/i);
    await expect(
      page.getByTestId("status-conciliacao-LT-DIP-01"),
    ).toContainText(/Justificada/i);
    await expect(page.getByTestId("btn-abrir-homologacao")).toBeEnabled();

    const resultadoAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const criticas = resultadoAxe.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(criticas).toEqual([]);
  },
);

// ===========================================================================
// CENÁRIO 4 — HOMOLOGAÇÃO, ATA OFICIAL (@MEDIA PRINT A4) E DOWNLOAD XLSX (IN-08)
// ===========================================================================

Given(
  "que todas as contagens e justificativas do ciclo ativo de inventário estão prontas para homologação",
  async ({ page }) => {
    const cicloId = "01950000-0000-7000-8000-000000000704";
    const itensProntos: InventarioItemContagemDto[] = [
      {
        id: "01950000-0000-7000-8000-000000000801",
        cicloId,
        produtoId: "prod-dip",
        loteId: "lote-dip-1",
        medicamento: "Dipirona Sódica 500mg",
        principioAtivo: "Dipirona Sódica",
        apresentacao: "500mg Comprimido",
        numeroLote: "LT-DIP-01",
        dataValidade: "2027-08-20",
        quantidadeTeorica: 50,
        quantidadeFisica: 50,
        divergencia: 0,
        motivoDivergencia: null,
        justificativaDivergencia: null,
        situacao: "CONFORME",
        conferidoPorId: USUARIO_FARMACEUTICO_INV.id,
        conferidoEm: "2026-12-04T10:00:00.000Z",
      },
      {
        id: "01950000-0000-7000-8000-000000000802",
        cicloId,
        produtoId: "prod-amx",
        loteId: "lote-amx-2",
        medicamento: "Amoxicilina 500mg",
        principioAtivo: "Amoxicilina",
        apresentacao: "500mg Cápsula",
        numeroLote: "LT-AMX-02",
        dataValidade: "2027-06-15",
        quantidadeTeorica: 20,
        quantidadeFisica: 15,
        divergencia: -5,
        motivoDivergencia: "OUTROS",
        justificativaDivergencia:
          "Entrega da CAF descarregada no plantao anterior sem guia",
        situacao: "JUSTIFICADO",
        conferidoPorId: USUARIO_FARMACEUTICO_INV.id,
        conferidoEm: "2026-12-04T10:05:00.000Z",
      },
    ];

    await configurarMocksSistemaInventario(page, {
      cicloAtivo: {
        id: cicloId,
        ubsId: UBS_ID_MOCK,
        numeroCiclo: "INV-2026-0004",
        status: "EM_ANDAMENTO",
        iniciadoEm: "2026-12-04T09:00:00.000Z",
        observacoesAbertura: null,
        abertoPor: {
          id: USUARIO_FARMACEUTICO_INV.id,
          nome: USUARIO_FARMACEUTICO_INV.nomeCompleto,
        },
        totalItens: 2,
        itensConferidos: 2,
        percentualConcluido: 100,
        totalDivergencias: 1,
      },
      itens: itensProntos,
      historico: [],
      atas: {},
    });

    await page.goto("/inventario");
    await page.getByTestId("btn-abrir-conciliacao-card").click();
    await expect(page.getByTestId("btn-abrir-homologacao")).toBeEnabled();
  },
);

When(
  "o farmacêutico acionar {string} e confirmar o fechamento no modal de homologação",
  async ({ page }, _botao: string) => {
    await page.getByTestId("btn-abrir-homologacao").click();
    await expect(
      page.getByTestId("modal-homologacao-inventario"),
    ).toBeVisible();
    await page.getByTestId("btn-confirmar-homologacao").click();
  },
);

Then(
  "um toast no inventário deve confirmar {string}",
  async ({ page }, mensagemToast: string) => {
    await expect(page.getByTestId("toast-inventario-sucesso")).toContainText(
      mensagemToast,
    );
  },
);

Then(
  "o modal da Ata Oficial de Inventário deve exibir o número {string} e o hash SHA-256 de integridade",
  async ({ page }, numeroAta: string) => {
    const modalAta = page.getByTestId("modal-ata-oficial-inventario");
    await expect(modalAta).toBeVisible();
    await expect(modalAta).toContainText(numeroAta);
    const hashEl = page.getByTestId("ata-hash-sha256");
    await expect(hashEl).toBeVisible();
    const hashTexto = (await hashEl.textContent())?.trim() ?? "";
    expect(hashTexto.length).toBe(64);
  },
);

When(
  "o navegador emular a mídia de impressão A4 \\({string}\\) na Ata Oficial",
  async ({ page }, _descricaoMidia: string) => {
    await page.emulateMedia({ media: "print" });
  },
);

Then(
  "apenas o container {string} com as assinaturas do farmacêutico e da gerência deve permanecer visível",
  async ({ page }, seletorArea: string) => {
    const areaImpressao = page.locator(seletorArea);
    await expect(areaImpressao).toBeVisible();
    await expect(page.getByTestId("rodape-assinaturas-ata")).toBeVisible();
    await expect(page.getByTestId("btn-imprimir-ata")).toBeHidden();
  },
);

When(
  "o navegador retornar ao modo de tela e o farmacêutico clicar em {string} na Ata Oficial",
  async ({ page }, _textoBotao: string) => {
    await page.emulateMedia({ media: "screen" });
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("btn-baixar-xlsx-ata").click();
    const download = await downloadPromise;
    ultimoDownloadInventarioFilename = download.suggestedFilename();
  },
);

Then(
  "a planilha Excel {string} do inventário mensal deve ser baixada nativamente pelo navegador",
  async ({ page: _page }, extensao: string) => {
    void _page;
    expect(ultimoDownloadInventarioFilename.toLowerCase()).toContain(
      extensao.toLowerCase(),
    );
  },
);

// ===========================================================================
// CENÁRIO 5 — JORNADA E2E FULL-STACK (IN-05 A IN-09 + REFLEXO NO ESTOQUE)
// ===========================================================================

When(
  "navega pelo menu lateral para a página de {string}",
  async ({ page }, nomeLink: string) => {
    await page
      .getByRole("link", { name: new RegExp(`^${nomeLink}$`, "i") })
      .click();
    await expect(
      page.getByRole("heading", { name: /Inventário Mensal de Medicamentos/i }),
    ).toBeVisible();
  },
);

When(
  "inicia um novo ciclo de inventário mensal confirmando o snapshot de saldos",
  async ({ page }) => {
    await page.getByTestId("btn-iniciar-novo-inventario").click();
    await expect(
      page.getByTestId("modal-iniciar-ciclo-inventario"),
    ).toBeVisible();
    await page.getByTestId("btn-confirmar-iniciar-ciclo").click();
    await expect(page.getByTestId("secao-contagem-fisica")).toBeVisible();
  },
);

When(
  "lança na bancada de inventário as quantidades físicas {string} no lote {string}, {string} no lote {string} e {string} no lote {string}",
  async (
    { page },
    q1: string,
    l1: string,
    q2: string,
    l2: string,
    q3: string,
    l3: string,
  ) => {
    await page.getByTestId(`input-contagem-${l1}`).fill(q1);
    await page.getByTestId(`input-contagem-${l2}`).fill(q2);
    await page.getByTestId(`input-contagem-${l3}`).fill(q3);

    await expect(
      page.getByTestId("indicador-autosave-inventario"),
    ).toContainText(/Todas as contagens salvas em rascunho/i, {
      timeout: 5000,
    });
  },
);

When(
  "avança para o Mapa de Conciliação selecionando {string} no lote {string} com a justificativa {string}",
  async ({ page }, motivoLabel: string, lote: string, justificativa: string) => {
    await page.getByTestId("btn-ir-mapa-conciliacao").click();
    await expect(page.getByTestId("secao-mapa-conciliacao")).toBeVisible();

    await page
      .getByTestId(`select-motivo-${lote}`)
      .selectOption({ label: motivoLabel });
    await page
      .getByTestId(`textarea-justificativa-${lote}`)
      .fill(justificativa);

    await expect(
      page.getByTestId(`status-conciliacao-${lote}`),
    ).toContainText(/Justificada/i);
    await expect(page.getByTestId("btn-abrir-homologacao")).toBeEnabled();
  },
);

When(
  "confirma a homologação atômica do ciclo de inventário no modal de fechamento",
  async ({ page }) => {
    await page.getByTestId("btn-abrir-homologacao").click();
    await expect(
      page.getByTestId("modal-homologacao-inventario"),
    ).toBeVisible();
    await page.getByTestId("btn-confirmar-homologacao").click();
  },
);

Then(
  "o modal da Ata Oficial de Inventário deve exibir o hash SHA-256 e isolar {string} em modo {string}",
  async ({ page }, seletorArea: string, midia: string) => {
    await expect(
      page.getByTestId("modal-ata-oficial-inventario"),
    ).toBeVisible();
    const hash = await page.getByTestId("ata-hash-sha256").textContent();
    expect((hash ?? "").trim().length).toBe(64);

    await page.emulateMedia({ media: midia as "print" | "screen" });
    await expect(page.locator(seletorArea)).toBeVisible();
    await expect(page.getByTestId("btn-imprimir-ata")).toBeHidden();
    await page.emulateMedia({ media: "screen" });
  },
);

Then(
  "ao acionar o download da planilha na Ata Oficial e navegar para o módulo de {string}, o saldo de {string} deve refletir {string} unidades",
  async (
    { page },
    moduloMenu: string,
    nomeMedicamento: string,
    saldoEsperado: string,
  ) => {
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("btn-baixar-xlsx-ata").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toContain(".xlsx");

    await page.getByRole("button", { name: "Fechar Ata Oficial" }).click();

    await page
      .getByRole("link", { name: new RegExp(`^${moduloMenu}$`, "i") })
      .click();
    await expect(
      page.getByRole("heading", { name: /Posição do Estoque Atual/i }),
    ).toBeVisible();

    const linhaMed = page.locator("tr", { hasText: nomeMedicamento });
    await expect(linhaMed).toContainText(saldoEsperado);
  },
);
