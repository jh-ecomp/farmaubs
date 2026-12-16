/**
 * [ADR-030 / ADR-032 / AL-05 a AL-09]: Passos BDD Playwright (Gherkin pt-BR) para o módulo
 * de Alertas, Notificações, Parâmetros Operacionais da UBS e Validade Curta no Recebimento.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import AxeBuilder from "@axe-core/playwright";
import {
  PerfilCodigo,
  type AlertaEstoqueItemDto,
  type AtualizarParametrosOperacionaisComando,
  type CriarEntradaEstoqueRequest,
  type ParametrosOperacionaisUbsDto,
  type ResumoAlertasUbsDto,
} from "@farmaubs/shared";

const { Given, When, Then } = createBdd();

const UBS_ID_ALERTAS = "01950000-0000-7000-8000-000000000001";

function criarUsuarioMock(perfilCodigo: PerfilCodigo) {
  return {
    id: "01950000-0000-7000-8000-000000000099",
    usuarioId: "01950000-0000-7000-8000-000000000099",
    nomeCompleto: "Dra. Maria das Graças (Farmacêutica UBS Centro)",
    nome: "Dra. Maria das Graças (Farmacêutica UBS Centro)",
    email: "farma.parnaiba@farmaubs.dev",
    perfilCodigo,
    perfil: [perfilCodigo],
    municipioId: "01950000-0000-7000-8000-000000000010",
    municipio_id: "01950000-0000-7000-8000-000000000010",
    unidadeIds: [UBS_ID_ALERTAS],
    unidade_id: UBS_ID_ALERTAS,
    deveTrocarSenha: false,
  };
}

interface EstadoMockAlertas {
  alertas: AlertaEstoqueItemDto[];
  parametros: ParametrosOperacionaisUbsDto;
  marcarTodosChamado: boolean;
  ultimoPutParametros: AtualizarParametrosOperacionaisComando | null;
  ultimaEntradaRecebimento: CriarEntradaEstoqueRequest | null;
}

function criarAlertasIniciais(): AlertaEstoqueItemDto[] {
  const agora = new Date().toISOString();
  return [
    {
      id: "01950000-0000-7000-8000-000000000901",
      ubsId: UBS_ID_ALERTAS,
      produtoId: "01950000-0000-7000-8000-000000000101",
      produtoNome: "Losartana Potássica 50mg",
      principioAtivo: "Losartana Potássica",
      apresentacao: "50mg Comprimido",
      unidadeMedida: "comp",
      loteId: "01950000-0000-7000-8000-000000000201",
      numeroLote: "LT-VENC-01",
      fabricanteNome: "Farmanguinhos / Fiocruz",
      tipoAlerta: "VENCIDO",
      severidade: "CRITICO",
      status: "ATIVO",
      titulo: "Lote vencido em prateleira",
      descricao: "Lote LT-VENC-01 vencido há 3 dias (25 unid.)",
      saldoAtual: 25,
      consumoMedioDiario: null,
      coberturaDias: null,
      diasParaVencer: -3,
      dataValidade: "2026-12-12",
      lidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: "01950000-0000-7000-8000-000000000902",
      ubsId: UBS_ID_ALERTAS,
      produtoId: "01950000-0000-7000-8000-000000000102",
      produtoNome: "Amoxicilina 500mg",
      principioAtivo: "Amoxicilina",
      apresentacao: "500mg Cápsula",
      unidadeMedida: "caps",
      loteId: null,
      numeroLote: null,
      fabricanteNome: null,
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      status: "ATIVO",
      titulo: "Risco de ruptura",
      descricao: "Cobertura estimada para 18 dias",
      saldoAtual: 18,
      consumoMedioDiario: 1.0,
      coberturaDias: 18,
      diasParaVencer: null,
      dataValidade: null,
      lidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: "01950000-0000-7000-8000-000000000903",
      ubsId: UBS_ID_ALERTAS,
      produtoId: "01950000-0000-7000-8000-000000000105",
      produtoNome: "Dipirona Sódica 500mg",
      principioAtivo: "Dipirona Sódica",
      apresentacao: "500mg Comprimido",
      unidadeMedida: "comp",
      loteId: "01950000-0000-7000-8000-000000000205",
      numeroLote: "LT-DIP-60",
      fabricanteNome: "EMS",
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "ATENCAO",
      status: "ATIVO",
      titulo: "Vencimento em atenção",
      descricao: "Lote LT-DIP-60 vence em 60 dias",
      saldoAtual: 80,
      consumoMedioDiario: null,
      coberturaDias: null,
      diasParaVencer: 60,
      dataValidade: "2027-02-13",
      lidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
  ];
}

function calcularResumoMock(alertas: AlertaEstoqueItemDto[]): ResumoAlertasUbsDto {
  const abertos = alertas.filter((a) => a.status !== "RESOLVIDO");
  const naoLidos = abertos.filter((a) => a.status === "ATIVO");
  const isVenc = (a: AlertaEstoqueItemDto) =>
    a.tipoAlerta === "VENCIDO" || a.tipoAlerta === "VENCIMENTO_PROXIMO";
  return {
    totalAtivos: abertos.length,
    totalNaoLidos: naoLidos.length,
    totalCriticos: naoLidos.filter((a) => a.severidade === "CRITICO").length,
    totalAtencao: naoLidos.filter((a) => a.severidade === "ATENCAO").length,
    porCategoria: {
      vencimentoCritico: abertos.filter(
        (a) => isVenc(a) && a.severidade === "CRITICO",
      ).length,
      vencimentoAtencao: abertos.filter(
        (a) => isVenc(a) && a.severidade === "ATENCAO",
      ).length,
      rupturaCritica: abertos.filter(
        (a) => !isVenc(a) && a.severidade === "CRITICO",
      ).length,
      rupturaAtencao: abertos.filter(
        (a) => !isVenc(a) && a.severidade === "ATENCAO",
      ).length,
    },
  };
}

let estadoGlobalAlertas: EstadoMockAlertas;

async function configurarMocksSistemaAlertas(
  page: Page,
  perfil: PerfilCodigo = PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
): Promise<EstadoMockAlertas> {
  const user = criarUsuarioMock(perfil);
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

  estadoGlobalAlertas = {
    alertas: criarAlertasIniciais(),
    parametros: {
      ubsId: UBS_ID_ALERTAS,
      ubsNome: "UBS Centro — Parnaíba/PI",
      limiarVencimentoDias: 90,
      estoqueSegurancaDias: 7,
      cafLeadTimeDays: 15,
      janelaConsumoDias: 90,
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
      pontoPedidoDias: 22,
      atualizadoEm: null,
      atualizadoPorNome: null,
    },
    marcarTodosChamado: false,
    ultimoPutParametros: null,
    ultimaEntradaRecebimento: null,
  };

  await page.addInitScript(
    ({ u, exp }) => {
      localStorage.setItem("@FarmaUBS:usuario", JSON.stringify(u));
      localStorage.setItem("@FarmaUBS:expiresAt", exp);
      localStorage.setItem("@FarmaUBS:ttlSeconds", "3600");
      localStorage.setItem("@FarmaUBS:warningSeconds", "300");
    },
    { u: user, exp: expiresAt },
  );

  await page.route("**/api/v1/acesso/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "X-Session-Expires-At": expiresAt },
      body: JSON.stringify({ ...user, expiresAt }),
    });
  });

  await page.route("**/api/v1/alertas/resumo*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(calcularResumoMock(estadoGlobalAlertas.alertas)),
    });
  });

  await page.route("**/api/v1/alertas/marcar-todos-lidos", async (route) => {
    estadoGlobalAlertas.marcarTodosChamado = true;
    const agora = new Date().toISOString();
    let count = 0;
    for (const a of estadoGlobalAlertas.alertas) {
      if (a.status === "ATIVO") {
        a.status = "LIDO";
        a.lidoEm = agora;
        count += 1;
      }
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ atualizados: count, lidoEm: agora }),
    });
  });

  await page.route("**/api/v1/alertas/*/lido", async (route) => {
    const url = new URL(route.request().url());
    const partes = url.pathname.split("/");
    const id = partes[partes.length - 2];
    const alvo = estadoGlobalAlertas.alertas.find((a) => a.id === id);
    const agora = new Date().toISOString();
    if (alvo) {
      alvo.status = "LIDO";
      alvo.lidoEm = agora;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id,
        status: "LIDO",
        lidoEm: agora,
        lidoPorId: user.id,
      }),
    });
  });

  await page.route("**/api/v1/alertas/parametros", async (route) => {
    if (route.request().method() === "PUT") {
      const body = JSON.parse(
        route.request().postData() ?? "{}",
      ) as AtualizarParametrosOperacionaisComando;
      estadoGlobalAlertas.ultimoPutParametros = body;
      estadoGlobalAlertas.parametros = {
        ...estadoGlobalAlertas.parametros,
        ...body,
        pontoPedidoDias: body.cafLeadTimeDays + body.estoqueSegurancaDias,
        atualizadoEm: new Date().toISOString(),
        atualizadoPorNome: user.nomeCompleto,
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          parametros: estadoGlobalAlertas.parametros,
          resumoRecalculo: {
            alertasAbertos: 2,
            alertasResolvidos: 1,
            totalAtivos: estadoGlobalAlertas.alertas.length,
          },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(estadoGlobalAlertas.parametros),
    });
  });

  await page.route("**/api/v1/alertas*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/v1/alertas") {
      await route.fallback();
      return;
    }
    const aba = url.searchParams.get("aba") ?? "TODOS";
    const apenasNaoLidos =
      url.searchParams.get("apenasNaoLidos") === "true";

    const itens = estadoGlobalAlertas.alertas.filter((a) => {
      const isVenc =
        a.tipoAlerta === "VENCIDO" || a.tipoAlerta === "VENCIMENTO_PROXIMO";
      if (aba === "VENCIMENTO" && !isVenc) return false;
      if (aba === "RUPTURA" && isVenc) return false;
      if (apenasNaoLidos && a.status !== "ATIVO") return false;
      return true;
    });

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        itens,
        total: itens.length,
        pagina: 1,
        limite: 50,
        totalPaginas: 1,
      }),
    });
  });

  return estadoGlobalAlertas;
}

// ===========================================================================
// AL-05 — SINO E DRAWER RÁPIDO
// ===========================================================================

Given(
  "que as APIs de alertas da UBS estão operacionais com {int} alertas não lidos sendo {int} {string} e {int} {string}",
  async ({ page }, _total: number, _criticos: number, _sev1: string, _atencao: number, _sev2: string) => {
    await configurarMocksSistemaAlertas(page);
  },
);

When(
  "o farmacêutico carregar o painel principal da aplicação",
  async ({ page }) => {
    await page.goto("/dashboard");
    await expect(
      page.getByTestId("widget-alertas-dashboard"),
    ).toBeVisible();
  },
);

Then(
  "o sino de notificações no cabeçalho deve exibir o contador {string} em destaque vermelho",
  async ({ page }, contador: string) => {
    const badge = page.getByTestId("badge-sino-alertas");
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText(contador);
    await expect(badge).toHaveAttribute("data-severidade", "CRITICO");
  },
);

Then(
  "possuir o rótulo acessível {string}",
  async ({ page }, rotulo: string) => {
    await expect(page.getByTestId("btn-sino-alertas")).toHaveAttribute(
      "aria-label",
      rotulo,
    );
  },
);

When(
  "ele clicar no sino, abrir a gaveta rápida e clicar em {string}",
  async ({ page }, textoBotao: string) => {
    await page.getByTestId("btn-sino-alertas").click();
    const drawer = page.getByTestId("drawer-rapido-alertas");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: textoBotao }).click();
  },
);

Then(
  "a requisição POST para marcar todos como lidos deve ser enviada e o badge do sino deve desaparecer",
  async ({ page }) => {
    expect(estadoGlobalAlertas.marcarTodosChamado).toBe(true);
    await expect(page.getByTestId("badge-sino-alertas")).toHaveCount(0);
  },
);

// ===========================================================================
// AL-06 — CENTRAL DE ALERTAS EM DUAS ABAS
// ===========================================================================

Given(
  "que as APIs da Central de Alertas retornam um lote {string} e um medicamento em {string}",
  async ({ page }, _statusLote: string, _tipoRuptura: string) => {
    await configurarMocksSistemaAlertas(page);
  },
);

When(
  "o farmacêutico acessar a página {string}",
  async ({ page }, rota: string) => {
    await page.goto(rota);
    await expect(
      page.getByTestId("pagina-central-alertas"),
    ).toBeVisible();
  },
);

Then(
  "a aba {string} deve exibir o lote vencido com botão {string}",
  async ({ page }, _nomeAba: string, labelBotao: string) => {
    await expect(
      page.getByTestId("linha-alerta-vencimento-LT-VENC-01"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(labelBotao, "i") }),
    ).toBeVisible();
  },
);

Then(
  "a tela Central de Alertas não deve apresentar violações críticas de acessibilidade WCAG 2.1 AA",
  async ({ page }) => {
    const resAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const criticas = resAxe.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(criticas).toEqual([]);
  },
);

When(
  "ele clicar na ação {string} do lote vencido",
  async ({ page }, _acao: string) => {
    await page.getByTestId("btn-baixar-vencimento-LT-VENC-01").click();
  },
);

Then(
  "deve abrir o modal de ajuste de saída com o lote selecionado e o motivo {string}",
  async ({ page }, motivoRotulo: string) => {
    const dialog = page.getByRole("dialog", {
      name: /Ajuste Rápido de Estoque/i,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("LT-VENC-01");
    await expect(
      dialog.locator("select").first(),
    ).toHaveValue("VENCIMENTO");
    await expect(dialog).toContainText(motivoRotulo);
  },
);

When(
  "ele fechar o modal e alternar para a aba {string}",
  async ({ page }, nomeAba: string) => {
    await page.keyboard.press("Escape");
    await page
      .getByRole("tab", { name: new RegExp(nomeAba, "i") })
      .click();
  },
);

Then(
  "a tabela de ruptura deve exibir saldo consolidado, consumo médio diário e cobertura em dias",
  async ({ page }) => {
    const tabela = page.getByTestId("tabela-alertas-ruptura");
    await expect(tabela).toBeVisible();
    await expect(tabela).toContainText("Amoxicilina 500mg");
    await expect(tabela).toContainText("1.00 un./dia");
    await expect(tabela).toContainText("18 dias");
  },
);

// ===========================================================================
// AL-07 — PARÂMETROS OPERACIONAIS DA UBS & RBAC
// ===========================================================================

Given(
  "que o usuário autenticado como {string} acessou a Central de Alertas",
  async ({ page }, perfilStr: string) => {
    await configurarMocksSistemaAlertas(page, perfilStr as PerfilCodigo);
    await page.goto("/alertas");
    await expect(page.getByTestId("pagina-central-alertas")).toBeVisible();
  },
);

When(
  "ele abrir o modal de parâmetros, alterar o prazo da CAF para {string} dias e segurança para {string} dias",
  async ({ page }, cafDias: string, segDias: string) => {
    await page.getByTestId("btn-abrir-parametros-ubs").click();
    await expect(page.getByTestId("modal-parametros-ubs")).toBeVisible();

    await page
      .getByLabel(/Tempo Médio de Entrega da CAF/i)
      .fill(cafDias);
    await page.getByLabel(/Estoque de Segurança/i).fill(segDias);
  },
);

Then(
  "o simulador visual deve exibir {string}",
  async ({ page }, textoSimulador: string) => {
    await expect(page.getByTestId("simulador-ponto-pedido-ubs")).toContainText(
      textoSimulador,
    );
  },
);

When("ele clicar em {string}", async ({ page }, textoBotao: string) => {
  await page
    .getByRole("button", { name: new RegExp(textoBotao, "i") })
    .click();
});

Then(
  "o sistema deve enviar PUT para {string} e exibir o resumo de alertas recalculados",
  async ({ page }, _endpoint: string) => {
    expect(estadoGlobalAlertas.ultimoPutParametros).not.toBeNull();
    expect(estadoGlobalAlertas.ultimoPutParametros?.cafLeadTimeDays).toBe(12);
    await expect(page.getByTestId("toast-central-alertas")).toContainText(
      /Parâmetros salvos! Alertas recalculados: 2 novos alertas identificados, 1 resolvido/i,
    );
  },
);

Given(
  "que o usuário autenticado como {string} abriu a visualização de parâmetros da UBS",
  async ({ page }, perfilStr: string) => {
    await configurarMocksSistemaAlertas(page, perfilStr as PerfilCodigo);
    await page.goto("/alertas");
    await page.getByTestId("btn-abrir-parametros-ubs").click();
    await expect(page.getByTestId("modal-parametros-ubs")).toBeVisible();
  },
);

Then(
  "os campos de parâmetros devem estar desabilitados e o botão {string} oculto",
  async ({ page }, _textoBotao: string) => {
    await expect(
      page.getByTestId("aviso-somente-leitura-parametros"),
    ).toBeVisible();
    await expect(
      page.getByLabel(/Tempo Médio de Entrega da CAF/i),
    ).toBeDisabled();
    await expect(page.getByTestId("btn-salvar-parametros-ubs")).toHaveCount(0);
  },
);

// ===========================================================================
// AL-08 — WIDGET DO DASHBOARD E MODAL BLOQUEANTE RF024
// ===========================================================================

Given(
  "que a UBS possui alertas ativos e o farmacêutico está na tela de Dashboard",
  async ({ page }) => {
    await configurarMocksSistemaAlertas(page);

    await page.route("**/api/v1/catalogo/produtos/busca*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "01950000-0000-7000-8000-000000000105",
            nomeGenerico: "Dipirona Sódica",
            denominacaoGenerica: "Dipirona Sódica",
            principioAtivo: "Dipirona Sódica",
            concentracao: "500mg",
            formaFarmaceutica: "Comprimido",
            unidadeMedida: "Comprimido",
            codigoCatmat: "BR0267203",
            ativo: true,
          },
        ]),
      });
    });

    await page.route("**/api/v1/catalogo/fabricantes*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "01950000-0000-7000-8000-000000000401",
            razaoSocial: "Farmanguinhos",
            nomeFantasia: "Farmanguinhos",
            cnpj: "33781055000135",
            ativo: true,
          },
        ]),
      });
    });

    await page.route("**/api/v1/recebimento/historico*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          itens: [],
          total: 0,
          pagina: 1,
          limite: 20,
          totalPaginas: 1,
        }),
      });
    });

    await page.route("**/api/v1/recebimento/entradas", async (route) => {
      estadoGlobalAlertas.ultimaEntradaRecebimento = JSON.parse(
        route.request().postData() ?? "{}",
      ) as CriarEntradaEstoqueRequest;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          entradaId: "ent-curta-1",
          numeroDocumento: "GUIA-CURTA-01",
          tipoDocumento: "GUIA_CAF",
          fornecedorOrigem: "CAF Central - SMS Parnaíba",
          dataRecebimento: new Date().toISOString(),
          totalItensProcessados: 1,
          totalUnidadesAbastecidas: 50,
          lotesAtualizados: [],
          avisosValidadeCurta: [],
        }),
      });
    });

    await page.goto("/dashboard");
  },
);

Then(
  "o widget de alertas do Dashboard deve exibir os contadores de criticidade e o atalho para {string}",
  async ({ page }, rotaDestino: string) => {
    const widget = page.getByTestId("widget-alertas-dashboard");
    await expect(widget).toBeVisible();
    await expect(page.getByTestId("widget-contador-criticos")).toContainText(
      "Críticos: 1",
    );
    await expect(page.getByTestId("widget-contador-atencao")).toContainText(
      "Atenção: 2",
    );
    await expect(
      page.getByTestId("btn-widget-abrir-central-alertas"),
    ).toHaveAttribute("href", rotaDestino);
  },
);

When(
  "ele registrar o recebimento do lote {string} com validade para daqui a {int} dias e acionar a confirmação da entrada",
  async ({ page }, numeroLote: string, diasValidade: number) => {
    await page.goto("/recebimento");

    await page.locator("#numeroDocumento").fill("GUIA-CURTA-01");

    const buscaInput = page.locator("#buscaMedicamentoCatalogo");
    await buscaInput.fill("Dipirona");
    const opcao = page.getByRole("option", { name: /Dipirona Sódica/i }).first();
    await expect(opcao).toBeVisible();
    await opcao.click();

    await page
      .locator("#fabricanteLoteSelect")
      .selectOption("01950000-0000-7000-8000-000000000401");
    await page.locator("#codigoLoteInput").fill(numeroLote);

    const dataAlvo = new Date(Date.now() + diasValidade * 86_400_000)
      .toISOString()
      .slice(0, 10);
    await page.locator("#dataValidadeInput").fill(dataAlvo);
    await page.locator("#quantidadeRecebidaInput").fill("50");

    await page
      .getByRole("button", { name: /Adicionar Item à Guia/i })
      .click();

    await page
      .getByRole("button", { name: /Confirmar Entrada no Estoque/i })
      .click();
  },
);

Then(
  "o modal {string} deve exigir a marcação de ciência antes de habilitar a confirmação",
  async ({ page }, _tituloEsperado: string) => {
    const modal = page.getByTestId("modal-confirmar-validade-curta");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(/Alerta de Recebimento: Lote com Validade Curta/i);
    await expect(page.getByTestId("btn-confirmar-validade-curta")).toBeDisabled();
  },
);

When(
  "ele marcar a caixa de ciência e confirmar o recebimento com validade curta",
  async ({ page }) => {
    await page.getByTestId("checkbox-ciencia-validade-curta").check();
    await page.getByTestId("btn-confirmar-validade-curta").click();
  },
);

Then(
  "a requisição de entrada deve ser enviada com {string}",
  async ({ page }, _flagTexto: string) => {
    await expect(
      page.getByText(/Entrada registrada! O estoque da UBS foi abastecido/i),
    ).toBeVisible();
    expect(
      estadoGlobalAlertas.ultimaEntradaRecebimento?.confirmacaoValidadeCurta,
    ).toBe(true);
  },
);

// ===========================================================================
// AL-09 — JORNADA E2E FULL-STACK
// ===========================================================================

When(
  "navega pelo menu lateral para a Central de {string}",
  async ({ page }, nomeLink: string) => {
    await page
      .getByRole("link", { name: new RegExp(`^${nomeLink}$`, "i") })
      .click();
    await expect(page.getByTestId("pagina-central-alertas")).toBeVisible();
  },
);

When(
  "altera os parâmetros da UBS definindo o prazo da CAF para {string} dias e salva",
  async ({ page }, cafDias: string) => {
    await page.getByTestId("btn-abrir-parametros-ubs").click();
    await expect(page.getByTestId("modal-parametros-ubs")).toBeVisible();
    await page.getByLabel(/Tempo Médio de Entrega da CAF/i).fill(cafDias);
    await page.getByTestId("btn-salvar-parametros-ubs").click();
  },
);

Then(
  "o painel deve confirmar o recálculo e a aba {string} deve exibir a severidade atualizada",
  async ({ page }, nomeAba: string) => {
    await expect(page.getByTestId("toast-central-alertas")).toContainText(
      /Parâmetros salvos/i,
    );
    await page.getByRole("tab", { name: new RegExp(nomeAba, "i") }).click();
    const tabelaRuptura = page.getByTestId("tabela-alertas-ruptura");
    await expect(tabelaRuptura).toBeVisible();
    await expect(tabelaRuptura).toContainText("Crítico");
  },
);

When(
  "ele registrar uma guia de recebimento com lote de validade curta em {int} dias confirmando a ciência obrigatória",
  async ({ page }, dias: number) => {
    await page
      .getByRole("link", { name: /^Recebimento$/i })
      .click();
    await page.locator("#numeroDocumento").fill("GUIA-AL-FULL-01");

    const busca = page.locator("#buscaMedicamentoCatalogo");
    await busca.fill("Dipirona");
    await page.getByRole("option", { name: /Dipirona Sódica/i }).first().click();

    await page
      .locator("#fabricanteLoteSelect")
      .selectOption("01950000-0000-7000-8000-000000000401");
    await page.locator("#codigoLoteInput").fill("LT-DIP-CURTO-FULL");

    const dataCurta = new Date(Date.now() + dias * 86_400_000)
      .toISOString()
      .slice(0, 10);
    await page.locator("#dataValidadeInput").fill(dataCurta);
    await page.locator("#quantidadeRecebidaInput").fill("40");

    await page.getByRole("button", { name: /Adicionar Item à Guia/i }).click();
    await page
      .getByRole("button", { name: /Confirmar Entrada no Estoque/i })
      .click();

    await expect(
      page.getByTestId("modal-confirmar-validade-curta"),
    ).toBeVisible();
    await page.getByTestId("checkbox-ciencia-validade-curta").check();
    await page.getByTestId("btn-confirmar-validade-curta").click();
    await expect(
      page.getByText(/Entrada registrada! O estoque da UBS foi abastecido/i),
    ).toBeVisible();
  },
);

Then(
  "o contador do sino de notificações no cabeçalho deve refletir o novo alerta de validade detectado",
  async ({ page }) => {
    const badge = page.getByTestId("badge-sino-alertas");
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText("3");
  },
);
