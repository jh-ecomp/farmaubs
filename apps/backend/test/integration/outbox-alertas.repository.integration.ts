import type { PayloadEventoAlertaOutbox } from "@farmaubs/shared";
import { DataSource, QueryRunner } from "typeorm";
import { TransactionContext } from "../../src/common/transaction/transaction-context.service";
import { ProcessarEventosOutboxAlertasUseCase } from "../../src/modules/alertas/application/use-cases/processar-eventos-outbox-alertas.use-case";
import type { NotificadorEmailAlertaPort } from "../../src/modules/alertas/domain/ports/notificador-email-alerta.port";
import { AlertasEstoquePgRepository } from "../../src/modules/alertas/infrastructure/adapters/alertas-estoque-pg.repository";
import { OutboxAlertasPgRepository } from "../../src/modules/alertas/infrastructure/adapters/outbox-alertas-pg.repository";
import { adminDatabaseUrl, appDatabaseUrl } from "../test-db";

/**
 * AL-04 (#319) - Camada B: integração do OutboxAlertasPgRepository e funções SECURITY DEFINER
 * rodando como farmaubs_app sem GUCs de requisição HTTP contra PostgreSQL real.
 */

const uid = (sufixo: string): string =>
  `8f000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;

const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_A2 = uid("a2");
const UBS_B1 = uid("b1");
const PROD_1 = uid("c1");
const ALERTA_1 = uid("d1");
const ALERTA_2 = uid("d2");
const USER_RESP_A1 = uid("e1");
const USER_INATIVO_A1 = uid("e2");
const USER_VINC_INATIVO_A1 = uid("e3");
const USER_RESIDENTE_A1 = uid("e4");
const USER_RESP_A2 = uid("e5");
const USER_RESP_B1 = uid("e6");

const EMAIL_SUFIXO = "@outbox-al04-integ.test";

function montarPayload(
  ubsId: string,
  municipioId: string,
  ubsNome: string,
  alertaId: string,
): PayloadEventoAlertaOutbox {
  return {
    alertaId,
    municipioId,
    ubsId,
    ubsNome,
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
    detectadoEm: "2026-12-04T03:00:00.000Z",
  };
}

describe("OutboxAlertasPgRepository - integração (farmaubs_app, SECURITY DEFINER, SKIP LOCKED)", () => {
  let admin: DataSource;
  let app: DataSource;
  let outboxRepo: OutboxAlertasPgRepository;
  let transactionContext: TransactionContext;
  let alertasRepo: AlertasEstoquePgRepository;

  async function limparEstadoMutavel(): Promise<void> {
    await admin.query(
      `DELETE FROM public.outbox_events WHERE municipio_id = ANY($1::uuid[])`,
      [[MUN_A, MUN_B]],
    );
  }

  async function limparTudo(): Promise<void> {
    await limparEstadoMutavel();
    await admin.query(
      `DELETE FROM public.user_units WHERE unidade_id = ANY($1::uuid[])`,
      [[UBS_A1, UBS_A2, UBS_B1]],
    );
    await admin.query(
      `DELETE FROM public.users WHERE id = ANY($1::uuid[])`,
      [
        [
          USER_RESP_A1,
          USER_INATIVO_A1,
          USER_VINC_INATIVO_A1,
          USER_RESIDENTE_A1,
          USER_RESP_A2,
          USER_RESP_B1,
        ],
      ],
    );
    await admin.query(
      `DELETE FROM public.parametros_operacionais_ubs WHERE ubs_id = ANY($1::uuid[])`,
      [[UBS_A1, UBS_A2, UBS_B1]],
    );
    await admin.query(
      `DELETE FROM public.unidades_saude WHERE id = ANY($1::uuid[])`,
      [[UBS_A1, UBS_A2, UBS_B1]],
    );
    await admin.query(
      `DELETE FROM public.municipios WHERE id = ANY($1::uuid[])`,
      [[MUN_A, MUN_B]],
    );
  }

  async function inserirEvento(params: {
    municipioId?: string;
    ubsId?: string;
    alertaId?: string;
    chave: string;
    status?: string;
    tentativas?: number;
    proximaTentativaEm?: Date;
  }): Promise<string> {
    const munId = params.municipioId ?? MUN_A;
    const ubsId = params.ubsId ?? UBS_A1;
    const alertaId = params.alertaId ?? ALERTA_1;
    const [row]: Array<{ id: string }> = await admin.query(
      `INSERT INTO public.outbox_events
         (municipio_id, ubs_id, aggregate_type, aggregate_id, event_type,
          canal, idempotency_key, payload, status, tentativas, proxima_tentativa_em)
       VALUES ($1, $2, 'ALERTA_ESTOQUE', $3, 'ALERTA_CRITICO_DETECTADO',
               'EMAIL', $4, $5::jsonb, COALESCE($6, 'PENDENTE'),
               COALESCE($7, 0), COALESCE($8, now()))
       RETURNING id`,
      [
        munId,
        ubsId,
        alertaId,
        params.chave,
        JSON.stringify(montarPayload(ubsId, munId, "UBS A1", alertaId)),
        params.status ?? null,
        params.tentativas ?? null,
        params.proximaTentativaEm ?? null,
      ],
    );
    return row.id;
  }

  beforeAll(async () => {
    admin = new DataSource({
      type: "postgres",
      url: adminDatabaseUrl(),
      synchronize: false,
      logging: false,
    });
    app = new DataSource({
      type: "postgres",
      url: appDatabaseUrl(),
      synchronize: false,
      logging: false,
    });
    await admin.initialize();
    await app.initialize();

    outboxRepo = new OutboxAlertasPgRepository(app);
    transactionContext = new TransactionContext(app);
    alertasRepo = new AlertasEstoquePgRepository(transactionContext);

    await limparTudo();

    await admin.query(
      `INSERT INTO public.municipios (id, nome, uf, codigo_ibge, ativo)
       VALUES ($1, 'Mun Outbox A', 'PI', '2209005', true),
              ($2, 'Mun Outbox B', 'PI', '2209006', true)`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO public.unidades_saude (id, municipio_id, nome, endereco, responsavel_tecnico)
       VALUES ($1, $4, 'UBS A1', 'Rua 1', 'Dra. Resp A1'),
              ($2, $4, 'UBS A2', 'Rua 2', 'Dr. Resp A2'),
              ($3, $5, 'UBS B1', 'Rua 3', 'Dra. Resp B1')`,
      [UBS_A1, UBS_A2, UBS_B1, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO public.parametros_operacionais_ubs (municipio_id, ubs_id)
       VALUES ($1, $2), ($1, $3), ($4, $5)`,
      [MUN_A, UBS_A1, UBS_A2, MUN_B, UBS_B1],
    );

    const [perfilResp]: Array<{ id: string }> = await admin.query(
      `INSERT INTO public.perfis (codigo, nome)
       VALUES ('FARMACEUTICO_RESPONSAVEL', 'Farmacêutico Responsável')
       ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome
       RETURNING id`,
    );
    const [perfilRes]: Array<{ id: string }> = await admin.query(
      `INSERT INTO public.perfis (codigo, nome)
       VALUES ('FARMACEUTICO_RESIDENTE', 'Farmacêutico Residente')
       ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome
       RETURNING id`,
    );

    await admin.query(
      `INSERT INTO public.users
         (id, municipio_id, nome_completo, email, senha_hash, perfil_id, ativo, deve_trocar_senha, tentativas_login_falhas)
       VALUES
         ($1, $7, 'Resp Ativo A1', $11, 'hash', $9, true, false, 0),
         ($2, $7, 'Resp Inativo A1', $12, 'hash', $9, false, false, 0),
         ($3, $7, 'Resp Vinculo Inativo A1', $13, 'hash', $9, true, false, 0),
         ($4, $7, 'Residente A1', $14, 'hash', $10, true, false, 0),
         ($5, $7, 'Resp Outra UBS A2', $15, 'hash', $9, true, false, 0),
         ($6, $8, 'Resp Outro Mun B1', $16, 'hash', $9, true, false, 0)`,
      [
        USER_RESP_A1,
        USER_INATIVO_A1,
        USER_VINC_INATIVO_A1,
        USER_RESIDENTE_A1,
        USER_RESP_A2,
        USER_RESP_B1,
        MUN_A,
        MUN_B,
        perfilResp.id,
        perfilRes.id,
        `resp.a1${EMAIL_SUFIXO}`,
        `inativo.a1${EMAIL_SUFIXO}`,
        `vinc.inativo.a1${EMAIL_SUFIXO}`,
        `residente.a1${EMAIL_SUFIXO}`,
        `resp.a2${EMAIL_SUFIXO}`,
        `resp.b1${EMAIL_SUFIXO}`,
      ],
    );

    await admin.query(
      `INSERT INTO public.user_units (usuario_id, unidade_id, ativo)
       VALUES ($1, $7, true),
              ($2, $7, true),
              ($3, $7, false),
              ($4, $7, true),
              ($5, $8, true),
              ($6, $9, true)`,
      [
        USER_RESP_A1,
        USER_INATIVO_A1,
        USER_VINC_INATIVO_A1,
        USER_RESIDENTE_A1,
        USER_RESP_A2,
        USER_RESP_B1,
        UBS_A1,
        UBS_A2,
        UBS_B1,
      ],
    );
  });

  beforeEach(async () => {
    await limparEstadoMutavel();
  });

  afterAll(async () => {
    await limparTudo();
    await admin?.destroy();
    await app?.destroy();
  });

  it("(a/b) SELECT direto como farmaubs_app sem GUC retorna 0 linhas; funções SECURITY DEFINER reservam e concluem sem GUC", async () => {
    const agora = new Date("2026-12-04T10:00:00.000Z");
    const eventoId = await inserirEvento({
      chave: "al04-rls-1",
      proximaTentativaEm: agora,
    });

    // (a) SELECT direto como farmaubs_app sem app.municipio_id -> fail-closed (0 linhas)
    const direto = await app.query(
      `SELECT id FROM public.outbox_events WHERE id = $1::uuid`,
      [eventoId],
    );
    expect(direto).toHaveLength(0);

    // (b) Sem nenhuma GUC definida, o repositório via SECURITY DEFINER reserva, lê flags e conclui
    const reservados = await outboxRepo.reservarEventosPendentes(10, agora, 120);
    expect(reservados).toHaveLength(1);
    expect(reservados[0].id).toBe(eventoId);
    expect(reservados[0].status).toBe("PROCESSANDO");
    expect(reservados[0].proximaTentativaEm).toEqual(
      new Date(agora.getTime() + 120_000),
    );

    const prefs = await outboxRepo.lerPreferenciasEmailUbs(UBS_A1);
    expect(prefs).toEqual({
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
    });

    const ok = await outboxRepo.marcarProcessado(eventoId, agora, null);
    expect(ok).toBe(true);

    const [conferido]: Array<{ status: string; processed_at: Date | null }> =
      await admin.query(
        `SELECT status, processed_at FROM public.outbox_events WHERE id = $1::uuid`,
        [eventoId],
      );
    expect(conferido.status).toBe("PROCESSADO");
    expect(conferido.processed_at).toEqual(agora);
  });

  it("(c) busca destinatários apenas da UBS do evento, com perfil FARMACEUTICO_RESPONSAVEL e usuário/vínculo ativos", async () => {
    const destinatariosA1 = await outboxRepo.buscarDestinatariosAlerta(UBS_A1);
    expect(destinatariosA1).toEqual([
      { nome: "Resp Ativo A1", email: `resp.a1${EMAIL_SUFIXO}` },
    ]);

    // Controle positivo: UBS_A2 possui responsável ativo, mas não vaza para UBS_A1
    const destinatariosA2 = await outboxRepo.buscarDestinatariosAlerta(UBS_A2);
    expect(destinatariosA2).toEqual([
      { nome: "Resp Outra UBS A2", email: `resp.a2${EMAIL_SUFIXO}` },
    ]);

    const destinatariosB1 = await outboxRepo.buscarDestinatariosAlerta(UBS_B1);
    expect(destinatariosB1).toEqual([
      { nome: "Resp Outro Mun B1", email: `resp.b1${EMAIL_SUFIXO}` },
    ]);
  });

  it("(d) SKIP LOCKED com duas conexões concorrentes não processa o mesmo evento duas vezes e lease expirado volta a ser elegível", async () => {
    const agora = new Date("2026-12-04T11:00:00.000Z");
    const e1 = await inserirEvento({
      chave: "al04-skip-1",
      proximaTentativaEm: agora,
    });
    const e2 = await inserirEvento({
      chave: "al04-skip-2",
      proximaTentativaEm: new Date(agora.getTime() + 1000),
    });

    const qr1: QueryRunner = app.createQueryRunner();
    const qr2: QueryRunner = app.createQueryRunner();
    await qr1.connect();
    await qr2.connect();
    await qr1.startTransaction();
    await qr2.startTransaction();

    try {
      // Conexão 1 mantém transação aberta após travar o 1º evento
      const lote1 = (await qr1.query(
        `SELECT id FROM public.outbox_reservar_eventos_pendentes(1, $1::timestamptz, 120)`,
        [new Date(agora.getTime() + 2000)],
      )) as Array<{ id: string }>;

      // Conexão 2 executa concorrentemente: SKIP LOCKED pula e1 e pega e2
      const lote2 = (await qr2.query(
        `SELECT id FROM public.outbox_reservar_eventos_pendentes(1, $1::timestamptz, 120)`,
        [new Date(agora.getTime() + 2000)],
      )) as Array<{ id: string }>;

      expect(lote1.map((r) => r.id)).toEqual([e1]);
      expect(lote2.map((r) => r.id)).toEqual([e2]);

      await qr1.commitTransaction();
      await qr2.commitTransaction();
    } finally {
      await qr1.release();
      await qr2.release();
    }

    // Antes do vencimento do lease (120s), nenhum dos dois é re-reservado
    const antesDoLease = await outboxRepo.reservarEventosPendentes(
      10,
      new Date(agora.getTime() + 60_000),
      120,
    );
    expect(antesDoLease).toHaveLength(0);

    // Após expirar o lease (agora + 2s + 120s), ambos voltam a ser elegíveis
    const aposLease = await outboxRepo.reservarEventosPendentes(
      10,
      new Date(agora.getTime() + 122_000),
      120,
    );
    expect(aposLease.map((e) => e.id).sort()).toEqual([e1, e2].sort());
  });

  it("(e) garante idempotência diária na gravação e não reenvia evento já concluído", async () => {
    const chave = `alerta:${UBS_A1}:RISCO_RUPTURA:${PROD_1}:consolidado:2026-12-04`;
    const payload = montarPayload(UBS_A1, MUN_A, "UBS A1", ALERTA_1);

    const qr = app.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        MUN_A,
      ]);
      await transactionContext.run(qr, async () => {
        await alertasRepo.registrarEventoOutbox({
          municipioId: MUN_A,
          ubsId: UBS_A1,
          aggregateId: ALERTA_1,
          eventType: "ALERTA_CRITICO_DETECTADO",
          idempotencyKey: chave,
          payload,
        });
        await alertasRepo.registrarEventoOutbox({
          municipioId: MUN_A,
          ubsId: UBS_A1,
          aggregateId: ALERTA_2,
          eventType: "ALERTA_CRITICO_DETECTADO",
          idempotencyKey: chave,
          payload,
        });
      });
      await qr.commitTransaction();
    } finally {
      await qr.release();
    }

    const envios: string[] = [];
    const notificador: NotificadorEmailAlertaPort = {
      enviarNotificacaoAlerta: async (_dto, ref) => {
        if (ref) envios.push(ref);
      },
    };
    const useCase = new ProcessarEventosOutboxAlertasUseCase(
      outboxRepo,
      notificador,
    );

    const agora = new Date(Date.now() + 5_000);
    const resumo1 = await useCase.execute(agora);
    expect(resumo1.reservados).toBe(1);
    expect(resumo1.enviados).toBe(1);

    // Nova gravação com mesma chave e novo ciclo não geram novo envio
    const qrDup = app.createQueryRunner();
    await qrDup.connect();
    await qrDup.startTransaction();
    try {
      await qrDup.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        MUN_A,
      ]);
      await transactionContext.run(qrDup, async () => {
        await alertasRepo.registrarEventoOutbox({
          municipioId: MUN_A,
          ubsId: UBS_A1,
          aggregateId: ALERTA_1,
          eventType: "ALERTA_CRITICO_DETECTADO",
          idempotencyKey: chave,
          payload,
        });
      });
      await qrDup.commitTransaction();
    } finally {
      await qrDup.release();
    }

    const resumo2 = await useCase.execute(new Date(agora.getTime() + 60_000));
    expect(resumo2.reservados).toBe(0);
    expect(envios).toHaveLength(1);
  });
});
