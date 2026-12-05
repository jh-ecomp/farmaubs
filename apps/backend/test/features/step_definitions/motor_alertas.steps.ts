import "reflect-metadata";
import { Before, Given, Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import { NotFoundException } from "@nestjs/common";
import {
  PADROES_PARAMETROS_UBS,
  PerfilCodigo,
  formatarDataCivilBrasil,
  type AuthenticatedUserPayload,
  type ListarAlertasPaginadoDto,
  type MarcarAlertaLidoResponseDto,
  type MarcarTodosAlertasLidosResponseDto,
  type ResumoAlertasUbsDto,
  type ResumoRecalculoAlertasDto,
} from "@farmaubs/shared";
import { AlertasController } from "../../../src/modules/alertas/api/controllers/alertas.controller";
import { AvaliarAlertasUbsUseCase } from "../../../src/modules/alertas/application/use-cases/avaliar-alertas-ubs.use-case";
import { ListarAlertasUseCase } from "../../../src/modules/alertas/application/use-cases/listar-alertas.use-case";
import { MarcarAlertaLidoUseCase } from "../../../src/modules/alertas/application/use-cases/marcar-alerta-lido.use-case";
import { MarcarTodosAlertasLidosUseCase } from "../../../src/modules/alertas/application/use-cases/marcar-todos-alertas-lidos.use-case";
import { ObterResumoAlertasUseCase } from "../../../src/modules/alertas/application/use-cases/obter-resumo-alertas.use-case";
import { ReavaliarAlertasUbsUseCase } from "../../../src/modules/alertas/application/use-cases/reavaliar-alertas-ubs.use-case";
import type {
  AlertaAtivoExistente,
  ConsumoProdutoParaAlerta,
  ContextoAvaliacaoEstoqueUbs,
  FiltrosListarAlertas,
  LoteParaAvaliacaoAlerta,
  RegistrarOutboxAlertaParams,
  RepositorioAlertasEstoquePort,
  UpsertAlertaParams,
  UpsertAlertaResultado,
} from "../../../src/modules/alertas/domain/ports/alertas-estoque.repository.port";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  SalvarParametrosParams,
  UbsOperacional,
} from "../../../src/modules/alertas/domain/ports/parametros-operacionais.repository.port";

/**
 * AL-03 - BDD: Motor de avaliação de alertas (AvaliarAlertasUbsUseCase e AlertasController).
 * Utiliza repositórios em memória pelas portas de domínio; restrições SQL e RLS reais
 * (incluindo ON CONFLICT DO NOTHING em outbox_events) são cobertas na Camada B.
 */

const MUN_ID = "8e000000-0000-4000-8000-000000000001";
const UBS_PRINCIPAL_ID = "8e000000-0000-4000-8000-000000000011";
const UBS_OUTRA_ID = "8e000000-0000-4000-8000-000000000012";
const USER_ID = "8e000000-0000-4000-8000-000000000021";
const DATA_BASE_ISO = "2026-06-15";
const AGORA_BASE = new Date(`${DATA_BASE_ISO}T15:00:00.000Z`);

interface ProdutoCatalogoFake {
  produtoId: string;
  produtoNome: string;
  principioAtivo: string;
  apresentacao: string;
  unidadeMedida: string;
}

const CATALOGO: Record<string, ProdutoCatalogoFake> = {
  "Losartana Potássica 50 mg": {
    produtoId: "8e000000-0000-4000-8000-000000000101",
    produtoNome: "Losartana Potássica 50 mg",
    principioAtivo: "Losartana potássica",
    apresentacao: "Comprimido 50 mg",
    unidadeMedida: "comp",
  },
  "Metformina 850 mg": {
    produtoId: "8e000000-0000-4000-8000-000000000102",
    produtoNome: "Metformina 850 mg",
    principioAtivo: "Cloridrato de metformina",
    apresentacao: "Comprimido 850 mg",
    unidadeMedida: "comp",
  },
};

function somarDiasIso(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias))
    .toISOString()
    .slice(0, 10);
}

function loteUuid(numeroLote: string): string {
  let hash = 0;
  for (let i = 0; i < numeroLote.length; i += 1) {
    hash = (hash * 31 + numeroLote.charCodeAt(i)) % 999999;
  }
  return `8e000000-0000-4000-9000-${String(hash).padStart(12, "0")}`;
}

class ParametrosEmMemoriaMotor implements RepositorioParametrosOperacionaisPort {
  private readonly ubss = new Map<string, UbsOperacional>();
  private readonly registros = new Map<string, RegistroParametrosUbs>();

  constructor(
    limiarVencimentoDias = 90,
    cafLeadTimeDays = 15,
    estoqueSegurancaDias = 7,
  ) {
    this.ubss.set(UBS_PRINCIPAL_ID, {
      id: UBS_PRINCIPAL_ID,
      municipioId: MUN_ID,
      nome: "UBS Centro Motor",
      cafLeadTimeDays,
    });
    this.ubss.set(UBS_OUTRA_ID, {
      id: UBS_OUTRA_ID,
      municipioId: MUN_ID,
      nome: "UBS Norte Motor",
      cafLeadTimeDays,
    });
    this.registros.set(UBS_PRINCIPAL_ID, {
      valores: {
        ...PADROES_PARAMETROS_UBS,
        limiarVencimentoDias,
        cafLeadTimeDays,
        estoqueSegurancaDias,
      },
      atualizadoEm: AGORA_BASE,
      atualizadoPorNome: "Configuração BDD",
    });
  }

  async buscarUbs(ubsId: string): Promise<UbsOperacional | null> {
    const ubs = this.ubss.get(ubsId);
    return ubs ? { ...ubs } : null;
  }

  async bloquearUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.buscarUbs(ubsId);
  }

  async buscarPorUbs(ubsId: string): Promise<RegistroParametrosUbs | null> {
    return this.registros.get(ubsId) ?? null;
  }

  async salvar(params: SalvarParametrosParams): Promise<void> {
    this.registros.set(params.ubsId, {
      valores: { ...params.valores },
      atualizadoEm: AGORA_BASE,
      atualizadoPorNome: "Configuração BDD",
    });
  }

  async atualizarCafLeadTimeUbs(ubsId: string, dias: number): Promise<void> {
    const ubs = this.ubss.get(ubsId);
    if (ubs) {
      this.ubss.set(ubsId, { ...ubs, cafLeadTimeDays: dias });
    }
  }
}

interface AlertaEmMemoria extends UpsertAlertaParams {
  id: string;
  status: "ATIVO" | "LIDO" | "RESOLVIDO";
  lidoEm: Date | null;
  lidoPorId: string | null;
  resolvidoEm: Date | null;
  motivoResolucao: string | null;
}

class AlertasEmMemoriaMotor implements RepositorioAlertasEstoquePort {
  lotes: LoteParaAvaliacaoAlerta[] = [];
  consumoDiarioPorProduto = new Map<string, number>();
  alertas: AlertaEmMemoria[] = [];
  outbox: RegistrarOutboxAlertaParams[] = [];
  private readonly outboxKeys = new Set<string>();
  private seq = 1;

  async carregarContextoAvaliacao(
    _ubsId: string,
    hoje: string,
    janelaConsumoDias: number,
  ): Promise<ContextoAvaliacaoEstoqueUbs> {
    const lotesComSaldo = this.lotes.filter((l) => l.saldoAtual > 0);
    const produtosMap = new Map<string, ConsumoProdutoParaAlerta>();

    for (const [produtoId, cmd] of this.consumoDiarioPorProduto.entries()) {
      const catalogo = Object.values(CATALOGO).find(
        (c) => c.produtoId === produtoId,
      );
      if (!catalogo) continue;
      const saldoValido = lotesComSaldo
        .filter((l) => l.produtoId === produtoId && l.dataValidade >= hoje)
        .reduce((acc, l) => acc + l.saldoAtual, 0);
      produtosMap.set(produtoId, {
        ...catalogo,
        saldoValido,
        totalDispensado: cmd * janelaConsumoDias,
      });
    }

    const alertasAbertosAtuais: AlertaAtivoExistente[] = this.alertas
      .filter((a) => a.status === "ATIVO" || a.status === "LIDO")
      .map((a) => ({
        id: a.id,
        tipoAlerta: a.tipoAlerta,
        produtoId: a.produtoId,
        loteId: a.loteId,
        severidade: a.severidade,
        status: a.status,
      }));

    return {
      lotesComSaldo,
      produtosHistorico: Array.from(produtosMap.values()),
      alertasAbertosAtuais,
    };
  }

  async upsertAlerta(params: UpsertAlertaParams): Promise<UpsertAlertaResultado> {
    const existente = this.alertas.find(
      (a) =>
        (a.status === "ATIVO" || a.status === "LIDO") &&
        a.ubsId === params.ubsId &&
        a.tipoAlerta === params.tipoAlerta &&
        a.produtoId === params.produtoId &&
        a.loteId === params.loteId,
    );
    if (existente) {
      const severidadeAnterior = existente.severidade;
      Object.assign(existente, params);
      return {
        alertaId: existente.id,
        criado: false,
        severidadeAnterior,
      };
    }

    const id = `8e000000-0000-4000-a000-${String(this.seq++).padStart(12, "0")}`;
    this.alertas.push({
      ...params,
      id,
      status: "ATIVO",
      lidoEm: null,
      lidoPorId: null,
      resolvidoEm: null,
      motivoResolucao: null,
    });
    return {
      alertaId: id,
      criado: true,
      severidadeAnterior: null,
    };
  }

  async resolverAlertas(
    ids: string[],
    motivo: string,
    resolvidoEm: Date,
  ): Promise<number> {
    let resolvidos = 0;
    for (const alerta of this.alertas) {
      if (
        ids.includes(alerta.id) &&
        (alerta.status === "ATIVO" || alerta.status === "LIDO")
      ) {
        alerta.status = "RESOLVIDO";
        alerta.resolvidoEm = resolvidoEm;
        alerta.motivoResolucao = motivo;
        resolvidos += 1;
      }
    }
    return resolvidos;
  }

  async registrarEventoOutbox(
    params: RegistrarOutboxAlertaParams,
  ): Promise<void> {
    // BDD usa repositório em memória; o ON CONFLICT DO NOTHING real no outbox_events
    // está provado em test/integration/alertas-estoque-pg.repository.integration.ts (caso 7).
    if (this.outboxKeys.has(params.idempotencyKey)) {
      return;
    }
    this.outboxKeys.add(params.idempotencyKey);
    this.outbox.push(params);
  }

  async obterResumo(ubsId: string): Promise<ResumoAlertasUbsDto> {
    const abertos = this.alertas.filter(
      (a) =>
        a.ubsId === ubsId && (a.status === "ATIVO" || a.status === "LIDO"),
    );
    const ehVencimento = (t: UpsertAlertaParams["tipoAlerta"]) =>
      t === "VENCIMENTO_PROXIMO" || t === "VENCIDO";

    return {
      totalAtivos: abertos.length,
      totalNaoLidos: abertos.filter((a) => a.status === "ATIVO").length,
      totalCriticos: abertos.filter((a) => a.severidade === "CRITICO").length,
      totalAtencao: abertos.filter((a) => a.severidade === "ATENCAO").length,
      porCategoria: {
        vencimentoCritico: abertos.filter(
          (a) => ehVencimento(a.tipoAlerta) && a.severidade === "CRITICO",
        ).length,
        vencimentoAtencao: abertos.filter(
          (a) => ehVencimento(a.tipoAlerta) && a.severidade === "ATENCAO",
        ).length,
        rupturaCritica: abertos.filter(
          (a) => !ehVencimento(a.tipoAlerta) && a.severidade === "CRITICO",
        ).length,
        rupturaAtencao: abertos.filter(
          (a) => !ehVencimento(a.tipoAlerta) && a.severidade === "ATENCAO",
        ).length,
      },
    };
  }

  async listarPaginado(
    _ubsId: string,
    _filtros: FiltrosListarAlertas,
  ): Promise<ListarAlertasPaginadoDto> {
    return { itens: [], total: 0, pagina: 1, limite: 20 };
  }

  async marcarLido(
    alertaId: string,
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarAlertaLidoResponseDto | null> {
    const alerta = this.alertas.find(
      (a) =>
        a.id === alertaId &&
        a.ubsId === ubsId &&
        (a.status === "ATIVO" || a.status === "LIDO"),
    );
    if (!alerta) {
      return null;
    }
    alerta.status = "LIDO";
    alerta.lidoEm = lidoEm;
    alerta.lidoPorId = usuarioId;
    return {
      id: alerta.id,
      status: "LIDO",
      lidoEm: lidoEm.toISOString(),
    };
  }

  async marcarTodosLidos(): Promise<MarcarTodosAlertasLidosResponseDto> {
    return { totalAtualizados: 0, lidoEm: AGORA_BASE.toISOString() };
  }
}

interface CenarioMotorContexto {
  parametrosRepo: ParametrosEmMemoriaMotor;
  alertasRepo: AlertasEmMemoriaMotor;
  avaliarUseCase: AvaliarAlertasUbsUseCase;
  controller: AlertasController;
  usuario: AuthenticatedUserPayload;
  agora: Date;
  ultimoResumoRecalculo: ResumoRecalculoAlertasDto | null;
  alertaIdReferencia: string | null;
  statusHttp: number | null;
  erroHttp: unknown;
}

let ctx: CenarioMotorContexto;

function inicializarMotor(
  limiarVencimentoDias = 90,
  cafLeadTimeDays = 15,
  estoqueSegurancaDias = 7,
): void {
  const parametrosRepo = new ParametrosEmMemoriaMotor(
    limiarVencimentoDias,
    cafLeadTimeDays,
    estoqueSegurancaDias,
  );
  const alertasRepo = new AlertasEmMemoriaMotor();
  const avaliarUseCase = new AvaliarAlertasUbsUseCase(
    parametrosRepo,
    alertasRepo,
  );
  const controller = new AlertasController(
    new ObterResumoAlertasUseCase(parametrosRepo, alertasRepo),
    new ListarAlertasUseCase(parametrosRepo, alertasRepo),
    new ReavaliarAlertasUbsUseCase(parametrosRepo, alertasRepo, avaliarUseCase),
    new MarcarAlertaLidoUseCase(parametrosRepo, alertasRepo),
    new MarcarTodosAlertasLidosUseCase(parametrosRepo, alertasRepo),
  );

  ctx = {
    parametrosRepo,
    alertasRepo,
    avaliarUseCase,
    controller,
    usuario: {
      id: USER_ID,
      email: "motor.alertas@farmaubs.test",
      nomeCompleto: "Farmacêutico Motor BDD",
      perfilId: "perfil-1",
      perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
      municipioId: MUN_ID,
      unidadeIds: [UBS_PRINCIPAL_ID, UBS_OUTRA_ID],
    },
    agora: new Date(AGORA_BASE.getTime()),
    ultimoResumoRecalculo: null,
    alertaIdReferencia: null,
    statusHttp: null,
    erroHttp: null,
  };
}

function obterCatalogo(nomeMedicamento: string): ProdutoCatalogoFake {
  const item = CATALOGO[nomeMedicamento];
  if (!item) {
    throw new Error(`Medicamento não cadastrado na fixture: ${nomeMedicamento}`);
  }
  return item;
}

function adicionarOuAtualizarLote(
  nomeMedicamento: string,
  numeroLote: string,
  saldo: number,
  diasParaVencer: number,
): void {
  const produto = obterCatalogo(nomeMedicamento);
  const hoje = formatarDataCivilBrasil(ctx.agora);
  const dataValidade = somarDiasIso(hoje, diasParaVencer);
  const idLote = loteUuid(numeroLote);
  const existente = ctx.alertasRepo.lotes.find((l) => l.loteId === idLote);
  if (existente) {
    existente.saldoAtual = saldo;
    existente.dataValidade = dataValidade;
    return;
  }
  ctx.alertasRepo.lotes.push({
    loteId: idLote,
    produtoId: produto.produtoId,
    produtoNome: produto.produtoNome,
    principioAtivo: produto.principioAtivo,
    apresentacao: produto.apresentacao,
    unidadeMedida: produto.unidadeMedida,
    numeroLote,
    dataValidade,
    saldoAtual: saldo,
  });
}

Before({ tags: "not @ignorar" }, function () {
  inicializarMotor();
});

Given(
  "que a UBS possui limiar de vencimento de {int} dias, lead time CAF de {int} dias e estoque de segurança de {int} dias no motor de alertas",
  function (limiar: number, caf: number, seguranca: number) {
    inicializarMotor(limiar, caf, seguranca);
  },
);

Given(
  "que o medicamento {string} possui consumo médio diário de {int} comprimidos\\/dia no motor de alertas",
  function (medicamento: string, cmd: number) {
    const produto = obterCatalogo(medicamento);
    ctx.alertasRepo.consumoDiarioPorProduto.set(produto.produtoId, cmd);
  },
);

Given(
  "possui o lote {string} com {int} comprimidos vencendo em {int} dias e o lote {string} com {int} comprimidos vencendo em {int} dias no motor de alertas",
  function (
    loteA: string,
    saldoA: number,
    diasA: number,
    loteB: string,
    saldoB: number,
    diasB: number,
  ) {
    adicionarOuAtualizarLote("Losartana Potássica 50 mg", loteA, saldoA, diasA);
    adicionarOuAtualizarLote("Losartana Potássica 50 mg", loteB, saldoB, diasB);
  },
);

Given(
  "seu saldo consolidado válido é configurado diretamente em {int} comprimidos sem gatilho de dispensação real",
  function (saldo: number) {
    adicionarOuAtualizarLote("Metformina 850 mg", "LT-MET-01", saldo, 180);
  },
);

Given(
  "que existe um alerta ativo de {string} para {string} com saldo válido de {int} comprimidos e consumo de {int} comprimidos\\/dia no motor de alertas",
  async function (
    tipoEsperado: string,
    medicamento: string,
    saldo: number,
    cmd: number,
  ) {
    const produto = obterCatalogo(medicamento);
    ctx.alertasRepo.consumoDiarioPorProduto.set(produto.produtoId, cmd);
    adicionarOuAtualizarLote(medicamento, "LT-RUP-01", saldo, 180);
    await ctx.avaliarUseCase.execute(UBS_PRINCIPAL_ID, ctx.agora);

    const alerta = ctx.alertasRepo.alertas.find(
      (a) =>
        a.produtoId === produto.produtoId &&
        a.tipoAlerta === tipoEsperado &&
        a.status === "ATIVO",
    );
    expect(alerta).to.not.equal(undefined);
    ctx.alertaIdReferencia = alerta!.id;
  },
);

Given(
  "que o medicamento {string} possui o lote {string} com {int} comprimidos vencendo em {int} dias no motor de alertas",
  function (
    medicamento: string,
    numeroLote: string,
    saldo: number,
    diasParaVencer: number,
  ) {
    adicionarOuAtualizarLote(medicamento, numeroLote, saldo, diasParaVencer);
  },
);

Given(
  "que existe um alerta ativo pertencente à UBS principal no motor de alertas",
  async function () {
    adicionarOuAtualizarLote("Losartana Potássica 50 mg", "LT-404", 20, 15);
    await ctx.avaliarUseCase.execute(UBS_PRINCIPAL_ID, ctx.agora);
    expect(ctx.alertasRepo.alertas).to.have.length(1);
    ctx.alertaIdReferencia = ctx.alertasRepo.alertas[0].id;
  },
);

When(
  "o motor de avaliação de alertas for executado diretamente na UBS",
  async function () {
    ctx.ultimoResumoRecalculo = await ctx.avaliarUseCase.execute(
      UBS_PRINCIPAL_ID,
      ctx.agora,
    );
  },
);

When(
  "o motor de avaliação de alertas for executado novamente no mesmo dia sem mudança de prazo",
  async function () {
    ctx.ultimoResumoRecalculo = await ctx.avaliarUseCase.execute(
      UBS_PRINCIPAL_ID,
      ctx.agora,
    );
  },
);

When(
  "o saldo consolidado válido de {string} for elevado diretamente para {int} comprimidos sem gatilho de recebimento real e o motor for reexecutado",
  async function (medicamento: string, novoSaldo: number) {
    adicionarOuAtualizarLote(medicamento, "LT-RUP-01", novoSaldo, 180);
    ctx.ultimoResumoRecalculo = await ctx.avaliarUseCase.execute(
      UBS_PRINCIPAL_ID,
      ctx.agora,
    );
  },
);

When(
  "a data civil avançar até o lote {string} ficar a {int} dias do vencimento e o motor for executado diretamente",
  async function (numeroLote: string, diasRestantesAlvo: number) {
    const lote = ctx.alertasRepo.lotes.find(
      (l) => l.numeroLote === numeroLote,
    );
    expect(lote).to.not.equal(undefined);
    const novaDataCivil = somarDiasIso(lote!.dataValidade, -diasRestantesAlvo);
    ctx.agora = new Date(`${novaDataCivil}T15:00:00.000Z`);
    ctx.ultimoResumoRecalculo = await ctx.avaliarUseCase.execute(
      UBS_PRINCIPAL_ID,
      ctx.agora,
    );
  },
);

When(
  "um usuário autenticado tentar marcar esse alerta como lido usando o cabeçalho de outra UBS do município",
  async function () {
    ctx.statusHttp = null;
    ctx.erroHttp = null;
    try {
      await ctx.controller.marcarLido(
        ctx.alertaIdReferencia!,
        UBS_OUTRA_ID,
        ctx.usuario,
      );
      ctx.statusHttp = 200;
    } catch (error) {
      ctx.erroHttp = error;
      if (error instanceof NotFoundException) {
        ctx.statusHttp = 404;
      }
    }
  },
);

Then(
  "não deve ser gerado alerta de {string} pois o saldo consolidado válido é de {int} comprimidos",
  function (tipoProibido: string, saldoConsolidadoEsperado: number) {
    const alertasTipo = ctx.alertasRepo.alertas.filter(
      (a) => a.tipoAlerta === tipoProibido,
    );
    expect(alertasTipo).to.have.length(0);

    const hoje = formatarDataCivilBrasil(ctx.agora);
    const produto = obterCatalogo("Losartana Potássica 50 mg");
    const saldoCalculado = ctx.alertasRepo.lotes
      .filter((l) => l.produtoId === produto.produtoId && l.dataValidade >= hoje)
      .reduce((acc, l) => acc + l.saldoAtual, 0);
    expect(saldoCalculado).to.equal(saldoConsolidadoEsperado);
  },
);

Then(
  "deve ser gerado um alerta {string} com severidade {string} especificamente para o lote {string}",
  function (tipoEsperado: string, severidadeEsperada: string, numeroLote: string) {
    const alertas = ctx.alertasRepo.alertas.filter(
      (a) => a.status === "ATIVO",
    );
    expect(alertas).to.have.length(1);
    expect(alertas[0].tipoAlerta).to.equal(tipoEsperado);
    expect(alertas[0].severidade).to.equal(severidadeEsperada);
    expect(alertas[0].loteId).to.equal(loteUuid(numeroLote));
  },
);

Then(
  "deve ser criado um alerta {string} com severidade {string} indicando cobertura de {int} dias",
  function (
    tipoEsperado: string,
    severidadeEsperada: string,
    coberturaEsperada: number,
  ) {
    const alertas = ctx.alertasRepo.alertas.filter(
      (a) => a.tipoAlerta === tipoEsperado && a.status === "ATIVO",
    );
    expect(alertas).to.have.length(1);
    expect(alertas[0].severidade).to.equal(severidadeEsperada);
    expect(alertas[0].coberturaDias).to.equal(coberturaEsperada);
  },
);

Then(
  "um evento {string} deve ser inserido no outbox do motor de alertas",
  function (eventTypeEsperado: string) {
    // Repositório em memória valida emissão de outbox pelo use case;
    // o ON CONFLICT DO NOTHING real está provado em alertas-estoque-pg.repository.integration.ts (caso 7).
    const eventos = ctx.alertasRepo.outbox.filter(
      (e) => e.eventType === eventTypeEsperado,
    );
    expect(eventos).to.have.length(1);
  },
);

Then(
  "o alerta anterior deve mudar automaticamente para o status {string} no motor de alertas",
  function (statusEsperado: string) {
    const alerta = ctx.alertasRepo.alertas.find(
      (a) => a.id === ctx.alertaIdReferencia,
    );
    expect(alerta).to.not.equal(undefined);
    expect(alerta!.status).to.equal(statusEsperado);
    expect(alerta!.resolvidoEm).to.not.equal(null);
  },
);

Then(
  "o resumo de alertas ativos da UBS deve totalizar {int}",
  async function (totalEsperado: number) {
    const resumo = await ctx.controller.obterResumo(
      UBS_PRINCIPAL_ID,
      ctx.usuario,
    );
    expect(resumo.totalAtivos).to.equal(totalEsperado);
  },
);

Then(
  "deve existir apenas {int} alerta ativo {string} com severidade {string} e apenas {int} evento no outbox do motor de alertas",
  function (
    qtdAlertas: number,
    tipoEsperado: string,
    severidadeEsperada: string,
    qtdEventos: number,
  ) {
    const ativos = ctx.alertasRepo.alertas.filter(
      (a) => a.status === "ATIVO" && a.tipoAlerta === tipoEsperado,
    );
    expect(ativos).to.have.length(qtdAlertas);
    expect(ativos[0].severidade).to.equal(severidadeEsperada);
    expect(ctx.alertasRepo.outbox).to.have.length(qtdEventos);
  },
);

Then(
  "o mesmo alerta deve subir para severidade {string} sem duplicar e registrar {string} no outbox do motor de alertas",
  function (novaSeveridade: string, eventTypeEsperado: string) {
    expect(ctx.alertasRepo.alertas).to.have.length(1);
    expect(ctx.alertasRepo.alertas[0].severidade).to.equal(novaSeveridade);
    expect(ctx.alertasRepo.outbox).to.have.length(2);
    expect(ctx.alertasRepo.outbox[1].eventType).to.equal(eventTypeEsperado);
  },
);

Then(
  "a API do motor de alertas deve responder com status 404 Not Found",
  function () {
    expect(ctx.statusHttp).to.equal(404);
    expect(ctx.erroHttp).to.be.an.instanceOf(NotFoundException);
  },
);
