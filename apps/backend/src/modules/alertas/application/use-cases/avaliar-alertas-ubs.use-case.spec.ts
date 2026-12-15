import {
  PADROES_PARAMETROS_UBS,
  type ListarAlertasPaginadoDto,
  type MarcarAlertaLidoResponseDto,
  type MarcarTodosAlertasLidosResponseDto,
  type ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import { UbsNaoEncontradaException } from "../../domain/errors/parametros-operacionais.errors";
import type {
  AlertaAtivoExistente,
  ConsumoProdutoParaAlerta,
  ContextoAvaliacaoEstoqueUbs,
  LoteParaAvaliacaoAlerta,
  RegistrarOutboxAlertaParams,
  RepositorioAlertasEstoquePort,
  UpsertAlertaParams,
  UpsertAlertaResultado,
} from "../../domain/ports/alertas-estoque.repository.port";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  SalvarParametrosParams,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";
import { AvaliarAlertasUbsUseCase } from "./avaliar-alertas-ubs.use-case";

const MUN_ID = "91000000-0000-4000-8000-000000000001";
const UBS_ID = "91000000-0000-4000-8000-000000000011";
const PROD_LOSARTANA = "91000000-0000-4000-8000-000000000101";
const PROD_METFORMINA = "91000000-0000-4000-8000-000000000102";
const LOTE_A = "91000000-0000-4000-8000-000000000201";
const LOTE_B = "91000000-0000-4000-8000-000000000202";

class FakeParametrosRepo implements RepositorioParametrosOperacionaisPort {
  ubs: UbsOperacional | null = {
    id: UBS_ID,
    municipioId: MUN_ID,
    nome: "UBS Centro",
    cafLeadTimeDays: 15,
  };
  registro: RegistroParametrosUbs | null = null;

  async buscarUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.ubs && this.ubs.id === ubsId ? this.ubs : null;
  }
  async bloquearUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.buscarUbs(ubsId);
  }
  async buscarPorUbs(): Promise<RegistroParametrosUbs | null> {
    return this.registro;
  }
  async salvar(_params: SalvarParametrosParams): Promise<void> {}
  async atualizarCafLeadTimeUbs(): Promise<void> {}
}

interface AlertaPersistidoFake extends UpsertAlertaParams {
  id: string;
  status: "ATIVO" | "LIDO" | "RESOLVIDO";
}

class FakeAlertasRepo implements RepositorioAlertasEstoquePort {
  lotesComSaldo: LoteParaAvaliacaoAlerta[] = [];
  produtosHistorico: ConsumoProdutoParaAlerta[] = [];
  alertas: AlertaPersistidoFake[] = [];
  outbox: RegistrarOutboxAlertaParams[] = [];
  outboxKeys = new Set<string>();
  resolvidosChamados: Array<{ ids: string[]; motivo: string }> = [];
  ultimaDataConsultaHoje: string | null = null;
  private seq = 1;

  async carregarContextoAvaliacao(
    _ubsId: string,
    hoje: string,
  ): Promise<ContextoAvaliacaoEstoqueUbs> {
    this.ultimaDataConsultaHoje = hoje;
    const abertos: AlertaAtivoExistente[] = this.alertas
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
      lotesComSaldo: this.lotesComSaldo,
      produtosHistorico: this.produtosHistorico,
      alertasAbertosAtuais: abertos,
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
      return { alertaId: existente.id, criado: false, severidadeAnterior };
    }
    const id = `91000000-0000-4000-8000-${String(this.seq++).padStart(12, "0")}`;
    this.alertas.push({ ...params, id, status: "ATIVO" });
    return { alertaId: id, criado: true, severidadeAnterior: null };
  }

  async resolverAlertas(ids: string[], motivo: string): Promise<number> {
    this.resolvidosChamados.push({ ids, motivo });
    let count = 0;
    for (const a of this.alertas) {
      if (ids.includes(a.id) && (a.status === "ATIVO" || a.status === "LIDO")) {
        a.status = "RESOLVIDO";
        count += 1;
      }
    }
    return count;
  }

  async registrarEventoOutbox(
    params: RegistrarOutboxAlertaParams,
  ): Promise<void> {
    if (this.outboxKeys.has(params.idempotencyKey)) {
      return;
    }
    this.outboxKeys.add(params.idempotencyKey);
    this.outbox.push(params);
  }

  async obterResumo(): Promise<ResumoAlertasUbsDto> {
    throw new Error("não utilizado neste teste");
  }
  async listarPaginado(): Promise<ListarAlertasPaginadoDto> {
    throw new Error("não utilizado neste teste");
  }
  async marcarLido(): Promise<MarcarAlertaLidoResponseDto | null> {
    throw new Error("não utilizado neste teste");
  }
  async marcarTodosLidos(): Promise<MarcarTodosAlertasLidosResponseDto> {
    throw new Error("não utilizado neste teste");
  }
}

describe("AvaliarAlertasUbsUseCase (Camada A)", () => {
  let paramRepo: FakeParametrosRepo;
  let alertasRepo: FakeAlertasRepo;
  let useCase: AvaliarAlertasUbsUseCase;

  const agoraBase = new Date("2026-12-04T15:00:00.000Z"); // 12:00 BRT de 2026-12-04

  beforeEach(() => {
    paramRepo = new FakeParametrosRepo();
    alertasRepo = new FakeAlertasRepo();
    useCase = new AvaliarAlertasUbsUseCase(paramRepo, alertasRepo);
  });

  it("falha com UbsNaoEncontradaException quando a UBS não existe", async () => {
    paramRepo.ubs = null;
    await expect(useCase.execute(UBS_ID, agoraBase)).rejects.toThrow(
      UbsNaoEncontradaException,
    );
  });

  it("consolida múltiplos lotes válidos sem gerar falso alerta de ruptura e gera alerta de vencimento apenas no lote curto", async () => {
    // 2026-12-04 + 40d = 2027-01-13; + 300d = 2027-09-30
    alertasRepo.lotesComSaldo = [
      {
        loteId: LOTE_A,
        produtoId: PROD_LOSARTANA,
        produtoNome: "Losartana Potássica 50 mg",
        principioAtivo: "Losartana Potássica",
        apresentacao: "50 mg com 30 comp",
        unidadeMedida: "comp",
        numeroLote: "LT-A",
        dataValidade: "2027-01-13",
        saldoAtual: 35,
      },
      {
        loteId: LOTE_B,
        produtoId: PROD_LOSARTANA,
        produtoNome: "Losartana Potássica 50 mg",
        principioAtivo: "Losartana Potássica",
        apresentacao: "50 mg com 30 comp",
        unidadeMedida: "comp",
        numeroLote: "LT-B",
        dataValidade: "2027-09-30",
        saldoAtual: 300,
      },
    ];
    alertasRepo.produtosHistorico = [
      {
        produtoId: PROD_LOSARTANA,
        produtoNome: "Losartana Potássica 50 mg",
        principioAtivo: "Losartana Potássica",
        apresentacao: "50 mg com 30 comp",
        unidadeMedida: "comp",
        saldoValido: 335,
        totalDispensado: 900, // 900 / 90 = 10/dia => cobertura 33d (> 22d)
      },
    ];

    const resumo = await useCase.execute(UBS_ID, agoraBase);

    expect(resumo).toEqual({
      alertasAbertos: 1,
      alertasResolvidos: 0,
      totalAtivos: 1,
    });
    expect(alertasRepo.alertas).toHaveLength(1);
    expect(alertasRepo.alertas[0]).toMatchObject({
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "ATENCAO",
      loteId: LOTE_A,
      diasParaVencer: 40,
    });
    expect(alertasRepo.outbox).toHaveLength(1);
    expect(alertasRepo.outbox[0].eventType).toBe("ALERTA_ATENCAO_DETECTADO");
    expect(alertasRepo.outbox[0].payload).toMatchObject({
      ubsNome: "UBS Centro",
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "ATENCAO",
      numeroLote: "LT-A",
      diasParaVencer: 40,
      pontoPedidoDias: null,
    });
  });

  it("lote vencendo hoje (diasParaVencer = 0) gera VENCIMENTO_PROXIMO CRITICO com mensagem 'vence hoje'", async () => {
    alertasRepo.lotesComSaldo = [
      {
        loteId: LOTE_A,
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Cloridrato de Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        numeroLote: "LT-HOJE",
        dataValidade: "2026-12-04",
        saldoAtual: 50,
      },
    ];
    alertasRepo.produtosHistorico = [
      {
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Cloridrato de Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        saldoValido: 50,
        totalDispensado: 0,
      },
    ];

    await useCase.execute(UBS_ID, agoraBase);

    expect(alertasRepo.alertas[0]).toMatchObject({
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "CRITICO",
      diasParaVencer: 0,
    });
    expect(alertasRepo.alertas[0].titulo).toContain("vence hoje");
    expect(alertasRepo.alertas[0].descricao).toContain("vence hoje");
  });

  it("usa fuso America/Sao_Paulo na virada de dia UTC (23h30 BRT = dia anterior, 00h05 BRT = dia seguinte)", async () => {
    // 23h30 BRT de 2026-12-04 == 02h30 UTC de 2026-12-05
    const noiteBrt = new Date("2026-12-05T02:30:00.000Z");
    alertasRepo.lotesComSaldo = [
      {
        loteId: LOTE_A,
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        numeroLote: "LT-VIRADA",
        dataValidade: "2026-12-04",
        saldoAtual: 10,
      },
    ];

    await useCase.execute(UBS_ID, noiteBrt);
    expect(alertasRepo.ultimaDataConsultaHoje).toBe("2026-12-04");
    expect(alertasRepo.alertas[0].tipoAlerta).toBe("VENCIMENTO_PROXIMO");
    expect(alertasRepo.alertas[0].diasParaVencer).toBe(0);
    expect(alertasRepo.outbox[0].idempotencyKey).toBe(
      `alerta:${UBS_ID}:VENCIMENTO_PROXIMO:${PROD_METFORMINA}:${LOTE_A}:2026-12-04`,
    );

    // 00h05 BRT de 2026-12-05 == 03h05 UTC de 2026-12-05 => lote virou VENCIDO (-1 dia)
    const madrugadaBrt = new Date("2026-12-05T03:05:00.000Z");
    await useCase.execute(UBS_ID, madrugadaBrt);
    expect(alertasRepo.ultimaDataConsultaHoje).toBe("2026-12-05");
    expect(alertasRepo.alertas.find((a) => a.status === "RESOLVIDO")).toBeDefined();
    expect(
      alertasRepo.alertas.find(
        (a) => a.status === "ATIVO" && a.tipoAlerta === "VENCIDO",
      ),
    ).toMatchObject({ diasParaVencer: -1, severidade: "CRITICO" });
  });

  it("não grava outbox ao atualizar alerta sem mudança de severidade; grava ao subir ATENCAO -> CRITICO em dia diferente", async () => {
    alertasRepo.produtosHistorico = [
      {
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        saldoValido: 360,
        totalDispensado: 1800, // CMD 20/dia => cobertura 18d (ATENCAO)
      },
    ];

    await useCase.execute(UBS_ID, agoraBase);
    expect(alertasRepo.outbox).toHaveLength(1);
    expect(alertasRepo.outbox[0].eventType).toBe("ALERTA_ATENCAO_DETECTADO");

    // Reexecuta no mesmo dia sem mudança de severidade (cobertura 17d, ainda ATENCAO)
    alertasRepo.produtosHistorico[0].saldoValido = 340;
    const resumo2 = await useCase.execute(UBS_ID, agoraBase);
    expect(resumo2).toEqual({
      alertasAbertos: 0,
      alertasResolvidos: 0,
      totalAtivos: 1,
    });
    expect(alertasRepo.outbox).toHaveLength(1);

    // Sobe para CRITICO no MESMO dia: useCase chama registrarEventoOutbox, mas chave diária é a mesma (descartada pelo ON CONFLICT)
    alertasRepo.produtosHistorico[0].saldoValido = 200; // 10d <= 15d
    await useCase.execute(UBS_ID, agoraBase);
    expect(alertasRepo.outbox).toHaveLength(1);

    // Sobe para CRITICO em OUTRO dia: gera novo evento ALERTA_CRITICO_DETECTADO com nova chave diária
    alertasRepo.alertas[0].severidade = "ATENCAO";
    const diaSeguinte = new Date("2026-12-05T15:00:00.000Z");
    await useCase.execute(UBS_ID, diaSeguinte);
    expect(alertasRepo.outbox).toHaveLength(2);
    expect(alertasRepo.outbox[1].eventType).toBe("ALERTA_CRITICO_DETECTADO");
    expect(alertasRepo.outbox[1].idempotencyKey).toContain("2026-12-05");
  });

  it("resolve automaticamente o alerta quando o estoque é normalizado", async () => {
    paramRepo.registro = {
      valores: { ...PADROES_PARAMETROS_UBS },
      atualizadoEm: agoraBase,
      atualizadoPorNome: "Farmacêutico",
    };
    alertasRepo.produtosHistorico = [
      {
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        saldoValido: 200,
        totalDispensado: 1800, // cobertura 10d -> CRITICO
      },
    ];
    await useCase.execute(UBS_ID, agoraBase);
    expect(alertasRepo.alertas).toHaveLength(1);

    // Reposição sobe cobertura para 60d
    alertasRepo.produtosHistorico[0].saldoValido = 1200;
    const resumo = await useCase.execute(UBS_ID, agoraBase);
    expect(resumo).toEqual({
      alertasAbertos: 0,
      alertasResolvidos: 1,
      totalAtivos: 0,
    });
    expect(alertasRepo.alertas[0].status).toBe("RESOLVIDO");
  });

  it("cenário 2: gera RISCO_RUPTURA CRITICO e grava payload completo no outbox com idempotency_key", async () => {
    alertasRepo.produtosHistorico = [
      {
        produtoId: PROD_METFORMINA,
        produtoNome: "Metformina 850 mg",
        principioAtivo: "Cloridrato de Metformina",
        apresentacao: "850 mg",
        unidadeMedida: "comp",
        saldoValido: 200,
        totalDispensado: 1800, // 20/dia em 90d => cobertura 10d <= leadTime 15d
      },
    ];

    const resumo = await useCase.execute(UBS_ID, agoraBase);

    expect(resumo).toEqual({
      alertasAbertos: 1,
      alertasResolvidos: 0,
      totalAtivos: 1,
    });
    expect(alertasRepo.alertas[0]).toMatchObject({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      loteId: null,
      coberturaDias: 10,
      consumoMedioDiario: 20,
    });
    const alertaId = alertasRepo.alertas[0].id;
    expect(alertasRepo.outbox).toHaveLength(1);
    expect(alertasRepo.outbox[0]).toEqual({
      municipioId: MUN_ID,
      ubsId: UBS_ID,
      aggregateId: alertaId,
      eventType: "ALERTA_CRITICO_DETECTADO",
      idempotencyKey: `alerta:${UBS_ID}:RISCO_RUPTURA:${PROD_METFORMINA}:consolidado:2026-12-04`,
      payload: {
        alertaId,
        municipioId: MUN_ID,
        ubsId: UBS_ID,
        ubsNome: "UBS Centro",
        tipoAlerta: "RISCO_RUPTURA",
        severidade: "CRITICO",
        produtoNome: "Metformina 850 mg",
        apresentacao: "850 mg",
        numeroLote: null,
        dataValidade: null,
        diasParaVencer: null,
        saldoAtual: 200,
        coberturaDias: 10,
        pontoPedidoDias: 22,
        detectadoEm: agoraBase.toISOString(),
      },
    });
  });

  it("lote vencido (diasParaVencer < 0) gera VENCIDO CRITICO e evento completo no outbox", async () => {
    alertasRepo.lotesComSaldo = [
      {
        loteId: LOTE_A,
        produtoId: PROD_LOSARTANA,
        produtoNome: "Losartana Potássica 50 mg",
        principioAtivo: "Losartana Potássica",
        apresentacao: "50 mg com 30 comp",
        unidadeMedida: "comp",
        numeroLote: "LT-VENC",
        dataValidade: "2026-12-01",
        saldoAtual: 12,
      },
    ];

    const resumo = await useCase.execute(UBS_ID, agoraBase);

    expect(resumo).toEqual({
      alertasAbertos: 1,
      alertasResolvidos: 0,
      totalAtivos: 1,
    });
    expect(alertasRepo.alertas[0]).toMatchObject({
      tipoAlerta: "VENCIDO",
      severidade: "CRITICO",
      loteId: LOTE_A,
      diasParaVencer: -3,
      dataValidade: "2026-12-01",
    });
    expect(alertasRepo.alertas[0].titulo).toContain("vencido");
    expect(alertasRepo.alertas[0].descricao).toContain("3 dias");

    const alertaId = alertasRepo.alertas[0].id;
    expect(alertasRepo.outbox).toHaveLength(1);
    expect(alertasRepo.outbox[0]).toEqual({
      municipioId: MUN_ID,
      ubsId: UBS_ID,
      aggregateId: alertaId,
      eventType: "ALERTA_CRITICO_DETECTADO",
      idempotencyKey: `alerta:${UBS_ID}:VENCIDO:${PROD_LOSARTANA}:${LOTE_A}:2026-12-04`,
      payload: {
        alertaId,
        municipioId: MUN_ID,
        ubsId: UBS_ID,
        ubsNome: "UBS Centro",
        tipoAlerta: "VENCIDO",
        severidade: "CRITICO",
        produtoNome: "Losartana Potássica 50 mg",
        apresentacao: "50 mg com 30 comp",
        numeroLote: "LT-VENC",
        dataValidade: "2026-12-01",
        diasParaVencer: -3,
        saldoAtual: 12,
        coberturaDias: null,
        pontoPedidoDias: null,
        detectadoEm: agoraBase.toISOString(),
      },
    });
  });
});
