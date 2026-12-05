import { Before, Given, Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import type {
  DestinatarioAlertaEmail,
  NotificacaoAlertaEmailDto,
  PayloadEventoAlertaOutbox,
} from "@farmaubs/shared";
import { ProcessarEventosOutboxAlertasUseCase } from "../../../src/modules/alertas/application/use-cases/processar-eventos-outbox-alertas.use-case";
import type { NotificadorEmailAlertaPort } from "../../../src/modules/alertas/domain/ports/notificador-email-alerta.port";
import type {
  EventoOutboxAlerta,
  OutboxAlertasRepositoryPort,
  PreferenciasEmailUbs,
  RegistrarFalhaOutboxParams,
} from "../../../src/modules/alertas/domain/ports/outbox-alertas.repository.port";

const MUN_ID = "8f100000-0000-4000-8000-000000000001";
const UBS_ID = "8f100000-0000-4000-8000-000000000011";
const EVT_ID = "8f100000-0000-4000-8000-000000000021";
const AGORA_BDD = new Date("2026-12-04T15:00:00.000Z");

class FakeOutboxBddRepo implements OutboxAlertasRepositoryPort {
  evento: EventoOutboxAlerta | null = null;
  preferencias: PreferenciasEmailUbs = {
    notificarEmailVencimento: true,
    notificarEmailRuptura: true,
  };
  destinatarios: DestinatarioAlertaEmail[] = [];

  async reservarEventosPendentes(
    limite: number,
    agora: Date,
    leaseSegundos: number,
  ): Promise<EventoOutboxAlerta[]> {
    if (!this.evento || limite < 1) return [];
    const elegivel =
      (this.evento.status === "PENDENTE" ||
        this.evento.status === "PROCESSANDO") &&
      this.evento.proximaTentativaEm.getTime() <= agora.getTime() &&
      this.evento.tentativas < 5;
    if (!elegivel) return [];

    this.evento.status = "PROCESSANDO";
    this.evento.proximaTentativaEm = new Date(
      agora.getTime() + leaseSegundos * 1000,
    );
    return [{ ...this.evento, payload: { ...this.evento.payload } }];
  }

  async lerPreferenciasEmailUbs(): Promise<PreferenciasEmailUbs | null> {
    return this.preferencias;
  }

  async buscarDestinatariosAlerta(): Promise<DestinatarioAlertaEmail[]> {
    return [...this.destinatarios];
  }

  async marcarProcessado(
    eventoId: string,
    processedAt: Date,
    erroMensagem: string | null = null,
  ): Promise<boolean> {
    if (!this.evento || this.evento.id !== eventoId) return false;
    this.evento.status = "PROCESSADO";
    this.evento.processedAt = processedAt;
    this.evento.erroMensagem = erroMensagem;
    return true;
  }

  async registrarFalha(params: RegistrarFalhaOutboxParams): Promise<boolean> {
    if (!this.evento || this.evento.id !== params.eventoId) return false;
    this.evento.tentativas = params.tentativas;
    this.evento.status = params.status;
    this.evento.proximaTentativaEm = params.proximaTentativaEm;
    this.evento.erroMensagem = params.erroMensagem;
    return true;
  }
}

interface OutboxBddWorld {
  repo: FakeOutboxBddRepo;
  envios: NotificacaoAlertaEmailDto[];
  erroEnvio: Error | null;
  useCase: ProcessarEventosOutboxAlertasUseCase;
}

function criarPayloadBase(
  overrides: Partial<PayloadEventoAlertaOutbox> = {},
): PayloadEventoAlertaOutbox {
  return {
    alertaId: "8f100000-0000-4000-8000-000000000031",
    municipioId: MUN_ID,
    ubsId: UBS_ID,
    ubsNome: "UBS Centro - Dr. João Silva Filho",
    tipoAlerta: "RISCO_RUPTURA",
    severidade: "CRITICO",
    produtoNome: "Insulina NPH",
    apresentacao: "100 UI/mL",
    numeroLote: null,
    dataValidade: null,
    diasParaVencer: null,
    saldoAtual: 10,
    coberturaDias: 3,
    pontoPedidoDias: 22,
    detectadoEm: AGORA_BDD.toISOString(),
    ...overrides,
  };
}

function criarEventoBase(
  payloadOverrides: Partial<PayloadEventoAlertaOutbox> = {},
): EventoOutboxAlerta {
  return {
    id: EVT_ID,
    municipioId: MUN_ID,
    ubsId: UBS_ID,
    aggregateType: "ALERTA_ESTOQUE",
    aggregateId: "8f100000-0000-4000-8000-000000000031",
    eventType: "ALERTA_CRITICO_DETECTADO",
    canal: "EMAIL",
    idempotencyKey: `alerta:${UBS_ID}:RISCO_RUPTURA:prod:consolidado:2026-12-04`,
    payload: criarPayloadBase(payloadOverrides),
    status: "PENDENTE",
    tentativas: 0,
    proximaTentativaEm: AGORA_BDD,
    erroMensagem: null,
    processedAt: null,
    createdAt: AGORA_BDD,
  };
}

Before(function (this: OutboxBddWorld) {
  this.repo = new FakeOutboxBddRepo();
  this.envios = [];
  this.erroEnvio = null;

  const notificador: NotificadorEmailAlertaPort = {
    enviarNotificacaoAlerta: async (dto: NotificacaoAlertaEmailDto) => {
      if (this.erroEnvio) {
        throw this.erroEnvio;
      }
      this.envios.push(dto);
    },
  };

  this.useCase = new ProcessarEventosOutboxAlertasUseCase(
    this.repo,
    notificador,
  );
});

Given(
  "que existe um evento {string} no outbox de alertas para ruptura de {string} na {string}",
  function (
    this: OutboxBddWorld,
    status: string,
    produto: string,
    ubsNome: string,
  ) {
    this.repo.evento = criarEventoBase({
      produtoNome: produto,
      ubsNome,
      tipoAlerta: "RISCO_RUPTURA",
    });
    this.repo.evento.status = status as EventoOutboxAlerta["status"];
  },
);

Given(
  "a UBS possui {string} igual a true no outbox de alertas",
  function (this: OutboxBddWorld, campo: string) {
    if (campo === "notificar_email_ruptura") {
      this.repo.preferencias.notificarEmailRuptura = true;
    } else if (campo === "notificar_email_vencimento") {
      this.repo.preferencias.notificarEmailVencimento = true;
    }
  },
);

Given(
  "o usuário {string} é o Farmacêutico Responsável ativo vinculado à UBS no outbox de alertas",
  function (this: OutboxBddWorld, email: string) {
    this.repo.destinatarios = [{ nome: "Farmacêutico Responsável", email }];
  },
);

Given(
  "que existe um evento {string} com {int} tentativas no outbox de alertas",
  function (this: OutboxBddWorld, status: string, tentativas: number) {
    this.repo.evento = criarEventoBase();
    this.repo.evento.status = status as EventoOutboxAlerta["status"];
    this.repo.evento.tentativas = tentativas;
    this.repo.destinatarios = [
      { nome: "Farmacêutico Responsável", email: "farma@farmaubs.dev" },
    ];
  },
);

Given(
  "o serviço de envio de e-mail do outbox está temporariamente indisponível",
  function (this: OutboxBddWorld) {
    this.erroEnvio = new Error("Serviço SMTP indisponível");
  },
);

Given(
  "que a UBS desativou {string} e existe evento de {string} no outbox de alertas",
  function (this: OutboxBddWorld, campo: string, tipoAlerta: string) {
    if (campo === "notificar_email_vencimento") {
      this.repo.preferencias.notificarEmailVencimento = false;
    }
    this.repo.evento = criarEventoBase({
      tipoAlerta: tipoAlerta as PayloadEventoAlertaOutbox["tipoAlerta"],
      numeroLote: "LT-01",
      dataValidade: "2027-01-15",
      diasParaVencer: 42,
    });
    this.repo.destinatarios = [
      { nome: "Farmacêutico Responsável", email: "farma@farmaubs.dev" },
    ];
  },
);

When(
  "o worker do outbox de alertas executar um ciclo de processamento",
  async function (this: OutboxBddWorld) {
    await this.useCase.execute(AGORA_BDD);
  },
);

Then(
  "o adaptador de e-mail do outbox deve enviar o alerta para {string}",
  function (this: OutboxBddWorld, emailEsperado: string) {
    expect(this.envios).to.have.lengthOf(1);
    expect(this.envios[0].destinatarios.map((d) => d.email)).to.include(
      emailEsperado,
    );
  },
);

Then(
  "o evento no outbox de alertas deve passar para o status {string} com {string} preenchido",
  function (this: OutboxBddWorld, statusEsperado: string, _campo: string) {
    expect(this.repo.evento?.status).to.equal(statusEsperado);
    expect(this.repo.evento?.processedAt).to.deep.equal(AGORA_BDD);
  },
);

Then(
  "o evento no outbox de alertas deve permanecer {string} com {string} igual a {int}",
  function (
    this: OutboxBddWorld,
    statusEsperado: string,
    _campo: string,
    tentativasEsperadas: number,
  ) {
    expect(this.repo.evento?.status).to.equal(statusEsperado);
    expect(this.repo.evento?.tentativas).to.equal(tentativasEsperadas);
  },
);

Then(
  "{string} no outbox de alertas deve ser postergada em {int} segundos com erro registrado",
  function (this: OutboxBddWorld, _campo: string, segundos: number) {
    const esperado = new Date(AGORA_BDD.getTime() + segundos * 1000);
    expect(this.repo.evento?.proximaTentativaEm.getTime()).to.equal(
      esperado.getTime(),
    );
    expect(this.repo.evento?.erroMensagem).to.contain("SMTP indisponível");
  },
);

Then(
  "nenhum e-mail deve ser disparado pelo outbox de alertas",
  function (this: OutboxBddWorld) {
    expect(this.envios).to.have.lengthOf(0);
  },
);
