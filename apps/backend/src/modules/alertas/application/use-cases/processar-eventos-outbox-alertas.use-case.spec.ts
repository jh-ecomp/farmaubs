import type {
  DestinatarioAlertaEmail,
  NotificacaoAlertaEmailDto,
  PayloadEventoAlertaOutbox,
} from "@farmaubs/shared";
import type { AlertasDiarioLoggerPort } from "../../domain/ports/alertas-diario-logger.port";
import type { NotificadorEmailAlertaPort } from "../../domain/ports/notificador-email-alerta.port";
import type {
  EventoOutboxAlerta,
  OutboxAlertasRepositoryPort,
  PreferenciasEmailUbs,
  RegistrarFalhaOutboxParams,
} from "../../domain/ports/outbox-alertas.repository.port";
import {
  DEFAULT_OUTBOX_LEASE_SEGUNDOS,
  ProcessarEventosOutboxAlertasUseCase,
} from "./processar-eventos-outbox-alertas.use-case";

const UBS_ID = "11111111-1111-4111-8111-111111111111";
const MUN_ID = "22222222-2222-4222-8222-222222222222";
const EVT_ID = "33333333-3333-4333-8333-333333333333";

function criarPayload(
  overrides: Partial<PayloadEventoAlertaOutbox> = {},
): PayloadEventoAlertaOutbox {
  return {
    alertaId: "44444444-4444-4444-8444-444444444444",
    municipioId: MUN_ID,
    ubsId: UBS_ID,
    ubsNome: "UBS Centro - Dr. João Silva Filho",
    tipoAlerta: "RISCO_RUPTURA",
    severidade: "CRITICO",
    produtoNome: "Insulina NPH",
    apresentacao: "100 UI/mL frasco-ampola",
    numeroLote: null,
    dataValidade: null,
    diasParaVencer: null,
    saldoAtual: 12,
    coberturaDias: 3,
    pontoPedidoDias: 22,
    detectadoEm: "2026-12-04T03:00:00.000Z",
    ...overrides,
  };
}

class FakeOutboxAlertasRepo implements OutboxAlertasRepositoryPort {
  eventos: EventoOutboxAlerta[] = [];
  preferenciasPorUbs = new Map<string, PreferenciasEmailUbs>();
  destinatariosPorUbs = new Map<string, DestinatarioAlertaEmail[]>();

  async reservarEventosPendentes(
    limite: number,
    agora: Date,
    leaseSegundos: number,
  ): Promise<EventoOutboxAlerta[]> {
    const elegiveis = this.eventos
      .filter(
        (e) =>
          (e.status === "PENDENTE" || e.status === "PROCESSANDO") &&
          e.proximaTentativaEm.getTime() <= agora.getTime() &&
          e.tentativas < 5,
      )
      .sort(
        (a, b) =>
          a.proximaTentativaEm.getTime() - b.proximaTentativaEm.getTime(),
      )
      .slice(0, limite);

    const leaseExpiraEm = new Date(agora.getTime() + leaseSegundos * 1000);
    return elegiveis.map((e) => {
      e.status = "PROCESSANDO";
      e.proximaTentativaEm = leaseExpiraEm;
      return { ...e, payload: { ...e.payload } };
    });
  }

  async lerPreferenciasEmailUbs(
    ubsId: string,
  ): Promise<PreferenciasEmailUbs | null> {
    return this.preferenciasPorUbs.get(ubsId) ?? null;
  }

  async buscarDestinatariosAlerta(
    ubsId: string,
  ): Promise<DestinatarioAlertaEmail[]> {
    return [...(this.destinatariosPorUbs.get(ubsId) ?? [])];
  }

  async marcarProcessado(
    eventoId: string,
    processedAt: Date,
    erroMensagem: string | null = null,
  ): Promise<boolean> {
    const evento = this.eventos.find((e) => e.id === eventoId);
    if (!evento) return false;
    evento.status = "PROCESSADO";
    evento.processedAt = processedAt;
    evento.erroMensagem = erroMensagem;
    return true;
  }

  async registrarFalha(params: RegistrarFalhaOutboxParams): Promise<boolean> {
    const evento = this.eventos.find((e) => e.id === params.eventoId);
    if (!evento) return false;
    evento.tentativas = params.tentativas;
    evento.status = params.status;
    evento.proximaTentativaEm = params.proximaTentativaEm;
    evento.erroMensagem = params.erroMensagem;
    return true;
  }
}

function criarEvento(
  overrides: Partial<EventoOutboxAlerta> = {},
): EventoOutboxAlerta {
  return {
    id: EVT_ID,
    municipioId: MUN_ID,
    ubsId: UBS_ID,
    aggregateType: "ALERTA_ESTOQUE",
    aggregateId: "44444444-4444-4444-8444-444444444444",
    eventType: "ALERTA_CRITICO_DETECTADO",
    canal: "EMAIL",
    idempotencyKey: `alerta:${UBS_ID}:RISCO_RUPTURA:prod-1:consolidado:2026-12-04`,
    payload: criarPayload(),
    status: "PENDENTE",
    tentativas: 0,
    proximaTentativaEm: new Date("2026-12-04T03:00:00.000Z"),
    erroMensagem: null,
    processedAt: null,
    createdAt: new Date("2026-12-04T03:00:00.000Z"),
    ...overrides,
  };
}

describe("ProcessarEventosOutboxAlertasUseCase (Camada A)", () => {
  let repo: FakeOutboxAlertasRepo;
  let envios: Array<{ dto: NotificacaoAlertaEmailDto; ref?: string }>;
  let notificador: NotificadorEmailAlertaPort;
  let logger: { log: jest.Mock; error: jest.Mock };
  let useCase: ProcessarEventosOutboxAlertasUseCase;

  beforeEach(() => {
    repo = new FakeOutboxAlertasRepo();
    envios = [];
    notificador = {
      enviarNotificacaoAlerta: jest.fn(async (dto, ref) => {
        envios.push({ dto, ref });
      }),
    };
    logger = {
      log: jest.fn(),
      error: jest.fn(),
    };
    useCase = new ProcessarEventosOutboxAlertasUseCase(
      repo,
      notificador,
      { frontendUrl: "https://farmaubs.dev" },
      logger as AlertasDiarioLoggerPort,
    );
  });

  it("envia e-mail em PT-BR com dados do alerta e link, marca PROCESSADO e não loga corpo/e-mails", async () => {
    const agora = new Date("2026-12-04T10:00:00.000Z");
    repo.eventos.push(criarEvento());
    repo.preferenciasPorUbs.set(UBS_ID, {
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
    });
    repo.destinatariosPorUbs.set(UBS_ID, [
      { nome: "Dra. Maria", email: "farma.parnaiba@farmaubs.dev" },
    ]);

    const resumo = await useCase.execute(agora);

    expect(resumo).toEqual({
      reservados: 1,
      enviados: 1,
      ignoradosPreferencia: 0,
      semDestinatario: 0,
      falhasTemporarias: 0,
      falhasDefinitivas: 0,
    });
    expect(envios).toHaveLength(1);
    expect(envios[0].ref).toBe(EVT_ID);
    expect(envios[0].dto.destinatarios).toEqual([
      { nome: "Dra. Maria", email: "farma.parnaiba@farmaubs.dev" },
    ]);
    expect(envios[0].dto.assunto).toContain("Insulina NPH");
    expect(envios[0].dto.corpoTexto).toContain("UBS Centro - Dr. João Silva Filho");
    expect(envios[0].dto.corpoTexto).toContain("Cobertura estimada: 3 dia(s)");
    expect(envios[0].dto.corpoTexto).toContain("https://farmaubs.dev/alertas");
    expect(envios[0].dto.corpoHtml).toContain("https://farmaubs.dev/alertas");

    expect(repo.eventos[0].status).toBe("PROCESSADO");
    expect(repo.eventos[0].processedAt).toEqual(agora);
    expect(repo.eventos[0].erroMensagem).toBeNull();

    const logs = logger.log.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logs).toContain(EVT_ID);
    expect(logs).not.toContain("farma.parnaiba@farmaubs.dev");
    expect(logs).not.toContain("Insulina NPH");
  });

  it("escapa HTML e formata alerta de vencimento com lote e validade em PT-BR", async () => {
    const agora = new Date("2026-12-04T10:00:00.000Z");
    repo.eventos.push(
      criarEvento({
        payload: criarPayload({
          tipoAlerta: "VENCIMENTO_PROXIMO",
          severidade: "ATENCAO",
          ubsNome: "UBS <Teste>",
          produtoNome: "Losartana",
          apresentacao: "50 mg",
          numeroLote: "LT-01",
          dataValidade: "2027-01-15",
          diasParaVencer: 42,
          saldoAtual: 80,
          coberturaDias: null,
          pontoPedidoDias: null,
        }),
      }),
    );
    repo.destinatariosPorUbs.set(UBS_ID, [
      { nome: "Dr. João", email: "joao@farmaubs.dev" },
    ]);

    await useCase.execute(agora);

    expect(envios[0].dto.corpoTexto).toContain("Lote: LT-01");
    expect(envios[0].dto.corpoTexto).toContain("Validade: 15/01/2027");
    expect(envios[0].dto.corpoTexto).toContain("Dias para vencer: 42");
    expect(envios[0].dto.corpoHtml).toContain("UBS &lt;Teste&gt;");
  });

  it("aplica backoff exponencial exato (60, 120, 240, 480s) e na 5ª falha muda para FALHA", async () => {
    const enviarMock = notificador.enviarNotificacaoAlerta as jest.Mock;
    enviarMock.mockRejectedValue(new Error("SMTP timeout"));

    repo.eventos.push(criarEvento());
    repo.destinatariosPorUbs.set(UBS_ID, [
      { nome: "Dra. Maria", email: "farma@farmaubs.dev" },
    ]);

    const t0 = new Date("2026-12-04T12:00:00.000Z");
    const atrasosEsperadosSegundos = [60, 120, 240, 480];

    let cursor = t0;
    for (let i = 0; i < atrasosEsperadosSegundos.length; i++) {
      const resumo = await useCase.execute(cursor);
      const evento = repo.eventos[0];
      const esperado = new Date(
        cursor.getTime() + atrasosEsperadosSegundos[i] * 1000,
      );

      expect(resumo.falhasTemporarias).toBe(1);
      expect(resumo.falhasDefinitivas).toBe(0);
      expect(evento.tentativas).toBe(i + 1);
      expect(evento.status).toBe("PENDENTE");
      expect(evento.proximaTentativaEm).toEqual(esperado);
      expect(evento.erroMensagem).toBe("SMTP timeout");

      // Antes do vencimento do backoff, o evento não pode ser reservado novamente
      const antes = await useCase.execute(new Date(esperado.getTime() - 1));
      expect(antes.reservados).toBe(0);

      cursor = esperado;
    }

    // 5ª tentativa falha -> status FALHA definitivo
    const resumoQuinta = await useCase.execute(cursor);
    expect(resumoQuinta.falhasTemporarias).toBe(0);
    expect(resumoQuinta.falhasDefinitivas).toBe(1);
    expect(repo.eventos[0].tentativas).toBe(5);
    expect(repo.eventos[0].status).toBe("FALHA");
    expect(repo.eventos[0].erroMensagem).toBe("SMTP timeout");

    // Evento em FALHA não volta a ser reservado
    const aposFalha = await useCase.execute(
      new Date(cursor.getTime() + 3_600_000),
    );
    expect(aposFalha.reservados).toBe(0);

    const errorLogs = logger.error.mock.calls.map((c) => String(c[0])).join("\n");
    expect(errorLogs).not.toContain("farma@farmaubs.dev");
  });

  it("torna evento PROCESSANDO elegível novamente quando o lease expira (relógio injetado)", async () => {
    const inicio = new Date("2026-12-04T14:00:00.000Z");
    const leaseExpiraEm = new Date(
      inicio.getTime() + DEFAULT_OUTBOX_LEASE_SEGUNDOS * 1000,
    );
    repo.eventos.push(
      criarEvento({
        status: "PROCESSANDO",
        proximaTentativaEm: leaseExpiraEm,
      }),
    );
    repo.destinatariosPorUbs.set(UBS_ID, [
      { nome: "Dra. Maria", email: "farma@farmaubs.dev" },
    ]);

    // 1ms antes do vencimento do lease: ainda bloqueado
    const antes = await useCase.execute(new Date(leaseExpiraEm.getTime() - 1));
    expect(antes.reservados).toBe(0);
    expect(envios).toHaveLength(0);

    // No instante da expiração do lease: volta a ser elegível e é concluído
    const noVencimento = await useCase.execute(leaseExpiraEm);
    expect(noVencimento.reservados).toBe(1);
    expect(noVencimento.enviados).toBe(1);
    expect(repo.eventos[0].status).toBe("PROCESSADO");
  });

  it("suprime envio quando notificar_email_* da UBS está false e marca PROCESSADO", async () => {
    const agora = new Date("2026-12-04T15:00:00.000Z");
    repo.eventos.push(
      criarEvento({
        payload: criarPayload({ tipoAlerta: "VENCIMENTO_PROXIMO" }),
      }),
    );
    repo.preferenciasPorUbs.set(UBS_ID, {
      notificarEmailVencimento: false,
      notificarEmailRuptura: true,
    });
    repo.destinatariosPorUbs.set(UBS_ID, [
      { nome: "Dra. Maria", email: "farma@farmaubs.dev" },
    ]);

    const resumo = await useCase.execute(agora);

    expect(resumo.ignoradosPreferencia).toBe(1);
    expect(envios).toHaveLength(0);
    expect(repo.eventos[0].status).toBe("PROCESSADO");
    expect(repo.eventos[0].processedAt).toEqual(agora);
    expect(repo.eventos[0].erroMensagem).toBeNull();
  });

  it("marca PROCESSADO com erro_mensagem='SEM_DESTINATARIO' e log sem envio quando UBS não tem responsável ativo", async () => {
    const agora = new Date("2026-12-04T16:00:00.000Z");
    repo.eventos.push(criarEvento());
    repo.destinatariosPorUbs.set(UBS_ID, []);

    const resumo = await useCase.execute(agora);

    expect(resumo.semDestinatario).toBe(1);
    expect(envios).toHaveLength(0);
    expect(repo.eventos[0].status).toBe("PROCESSADO");
    expect(repo.eventos[0].processedAt).toEqual(agora);
    expect(repo.eventos[0].erroMensagem).toBe("SEM_DESTINATARIO");
    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining("SEM_DESTINATARIO"),
    );
  });
});
