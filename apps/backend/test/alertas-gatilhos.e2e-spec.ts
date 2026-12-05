import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { Server } from "node:http";
import request from "supertest";
import * as bcrypt from "bcrypt";
import { DataSource } from "typeorm";
import { formatarDataCivilBrasil } from "@farmaubs/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { TransactionContext } from "../src/common/transaction/transaction-context.service";
import { AvaliarAlertasUbsUseCase } from "../src/modules/alertas/application/use-cases/avaliar-alertas-ubs.use-case";
import { adminDatabaseUrl } from "./test-db";

/**
 * AL-04 (Checkpoint 2A) - Camada C: ligação real dos gatilhos de mutação ao motor de alertas
 * via AppModule + PostgreSQL (porta 5435), validando disparo e isolamento por SAVEPOINT.
 */

const uid = (sufixo: string): string =>
  `8b000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;

const MUN_A = uid("a");
const UBS_A1 = uid("a1");
const FABRICANTE = uid("d1");
const PRODUTO = uid("c1");
const PACIENTE = uid("f1");
const USER_FARMA = uid("e1");
const EMAIL_SUFIXO = "@alertas-gatilhos-e2e.test";
const EMAIL_FARMA = `farmaceutico${EMAIL_SUFIXO}`;
const SENHA_FARMA = "Gatilhos@123456";

describe("Gatilhos de Alertas e Isolamento por SAVEPOINT (E2E - Camada C)", () => {
  let app: INestApplication;
  let admin: DataSource;
  let moduleFixture: TestingModule;
  let tokenFarma: string;
  let contador = 0;

  const server = (): Server => app.getHttpServer() as Server;

  async function login(email: string, senha: string): Promise<string> {
    const res = await request(server())
      .post("/api/v1/acesso/login")
      .send({ email, senha });
    expect(res.status).toBe(200);
    return res.headers.authorization as string;
  }

  async function inserirLote(saldo: number): Promise<string> {
    contador += 1;
    const rows: Array<{ id: string }> = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id,
         numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, $5, '2030-01-01', $6, 'ATIVO')
       RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE, `GAT-${contador}`, saldo],
    );
    return rows[0].id;
  }

  async function limpar(): Promise<void> {
    const muns = [MUN_A];
    await admin.query(
      `DELETE FROM outbox_events WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM alertas_estoque WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM parametros_operacionais_ubs WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM dispensacao_itens WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM dispensacoes WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM movimentacoes_estoque WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM lotes WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM pacientes WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );

    const ids = (
      await admin.query(`SELECT id FROM users WHERE email LIKE $1`, [
        `%${EMAIL_SUFIXO}`,
      ])
    ).map((u: { id: string }) => u.id);
    if (ids.length > 0) {
      const refs = await admin.query(
        `SELECT c.conrelid::regclass::text AS tabela, a.attname AS coluna
           FROM pg_constraint c
           JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
          WHERE c.contype = 'f'
            AND c.confrelid = 'public.users'::regclass
            AND c.conrelid <> 'public.users'::regclass
            AND array_length(c.conkey, 1) = 1`,
      );
      for (const r of refs) {
        await admin.query(
          `DELETE FROM ${r.tabela} WHERE ${r.coluna} = ANY($1::uuid[])`,
          [ids],
        );
      }
    }
    await admin.query(`DELETE FROM users WHERE email LIKE $1`, [
      `%${EMAIL_SUFIXO}`,
    ]);
    await admin.query(`DELETE FROM unidades_saude WHERE id = $1::uuid`, [
      UBS_A1,
    ]);
    await admin.query(`DELETE FROM municipios WHERE id = ANY($1::uuid[])`, [
      muns,
    ]);
    await admin.query(`DELETE FROM produtos WHERE id = $1::uuid`, [PRODUTO]);
    await admin.query(`DELETE FROM fabricantes WHERE id = $1::uuid`, [
      FABRICANTE,
    ]);
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    await admin.initialize();
    await limpar();

    const [perfil] = await admin.query(
      `SELECT id FROM perfis WHERE codigo = 'FARMACEUTICO_RESPONSAVEL'`,
    );

    await admin.query(
      `INSERT INTO municipios (id, nome, uf, codigo_ibge)
       VALUES ($1, 'Município Gatilhos E2E', 'PI', '9900091')`,
      [MUN_A],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome, caf_lead_time_days)
       VALUES ($1, $2, 'UBS Gatilhos E2E A1', 15)`,
      [UBS_A1, MUN_A],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Fabricante Gatilhos E2E', 'Fab Gatilhos E2E')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo)
       VALUES ($1, 'Gatilhos Losartana', 'Losartana potássica', 'Comprimido 50 mg', 'GERAL', true)`,
      [PRODUTO],
    );
    await admin.query(
      `INSERT INTO pacientes (id, municipio_id, cns, cpf, nome_completo, data_nascimento)
       VALUES ($1, $2, '900000000000091', '90000000091', 'Paciente Gatilhos E2E', '1985-05-10')`,
      [PACIENTE, MUN_A],
    );
    await admin.query(
      `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id,
                          ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
       VALUES ($1, $2, 'Farmacêutico Gatilhos E2E', $3, $4, $5, true, false, 0, now())`,
      [
        USER_FARMA,
        MUN_A,
        EMAIL_FARMA,
        await bcrypt.hash(SENHA_FARMA, 4),
        perfil.id,
      ],
    );
    await admin.query(
      `INSERT INTO user_units (usuario_id, unidade_id, ativo) VALUES ($1, $2, true)`,
      [USER_FARMA, UBS_A1],
    );
    await admin.query(
      `INSERT INTO parametros_operacionais_ubs (
         municipio_id, ubs_id, limiar_vencimento_dias, estoque_seguranca_dias,
         caf_lead_time_days, janela_consumo_dias, notificar_email_vencimento, notificar_email_ruptura
       ) VALUES ($1, $2, 90, 7, 15, 30, true, true)`,
      [MUN_A, UBS_A1],
    );

    const loteConsumo = await inserirLote(300);
    const hojeIso = `${formatarDataCivilBrasil(new Date())}T15:00:00Z`;
    const [dispensacao] = await admin.query(
      `INSERT INTO dispensacoes (municipio_id, unidade_id, paciente_id,
         dispensador_id, numero_atendimento, status, created_at)
       VALUES ($1, $2, $3, $4, 'GAT-DISP-001', 'concluida', $5)
       RETURNING id`,
      [MUN_A, UBS_A1, PACIENTE, USER_FARMA, hojeIso],
    );
    await admin.query(
      `INSERT INTO dispensacao_itens (municipio_id, dispensacao_id,
         medicamento_id, lote_id, quantidade_dispensada)
       VALUES ($1, $2, $3, $4, 300)`,
      [MUN_A, dispensacao.id, PRODUTO, loteConsumo],
    );

    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    tokenFarma = await login(EMAIL_FARMA, SENHA_FARMA);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    if (app) await app.close();
    if (admin?.isInitialized) {
      await limpar();
      await admin.destroy();
    }
  });

  it("(a) ajuste de saída que reduz o saldo abaixo do ponto de pedido dispara o motor e aparece em GET /api/v1/alertas", async () => {
    // Consumo de 300 em janela de 30 dias => CMD = 10/dia; ponto de pedido = 15 + 7 = 22 dias (220 un).
    // O lote semente já tem 300 un (30 dias >= 22 dias), portanto começa sem alerta de ruptura.
    const lotesExistentes: Array<{ id: string }> = await admin.query(
      `SELECT id FROM lotes WHERE municipio_id = $1::uuid ORDER BY created_at ASC`,
      [MUN_A],
    );
    const loteId = lotesExistentes[0].id;

    const antes = await request(server())
      .get("/api/v1/alertas")
      .set("Authorization", tokenFarma)
      .set("x-unidade-id", UBS_A1);
    expect(antes.status).toBe(200);
    expect(antes.body.itens).toHaveLength(0);

    const ajusteRes = await request(server())
      .post(`/api/v1/estoque/lotes/${loteId}/ajustes`)
      .set("Authorization", tokenFarma)
      .send({
        tipoOperacao: "SAIDA",
        quantidade: 150,
        motivo: "AVARIA_FISICA",
        justificativa: "Avaria física para teste de disparo automático de alerta",
      });

    expect(ajusteRes.status).toBe(201);
    expect(ajusteRes.body.saldoAtualizado).toBe(150);

    const depois = await request(server())
      .get("/api/v1/alertas")
      .set("Authorization", tokenFarma)
      .set("x-unidade-id", UBS_A1);

    expect(depois.status).toBe(200);
    expect(depois.body.itens.length).toBeGreaterThanOrEqual(1);
    const alertaRuptura = depois.body.itens.find(
      (item: { produtoId: string; tipoAlerta: string }) =>
        item.produtoId === PRODUTO && item.tipoAlerta === "RISCO_RUPTURA",
    );
    expect(alertaRuptura).toBeDefined();
    expect(alertaRuptura.saldoAtual).toBe(150);
  });

  it("(b) erro SQL real no motor (SELECT 1/0) sofre ROLLBACK TO SAVEPOINT sem desfazer saldo nem movimentação", async () => {
    const loteId = await inserirLote(100);
    const avaliarUseCase = moduleFixture.get(AvaliarAlertasUbsUseCase);
    const transactionContext = moduleFixture.get(TransactionContext);

    const spy = jest
      .spyOn(avaliarUseCase, "execute")
      .mockImplementationOnce(async () => {
        await transactionContext.getManager().query("SELECT 1/0");
        throw new Error("SELECT 1/0 não lançou erro SQL");
      });

    const ajusteRes = await request(server())
      .post(`/api/v1/estoque/lotes/${loteId}/ajustes`)
      .set("Authorization", tokenFarma)
      .send({
        tipoOperacao: "SAIDA",
        quantidade: 20,
        motivo: "AVARIA_FISICA",
        justificativa:
          "Ajuste com falha SQL simulada no motor para validar SAVEPOINT",
      });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(ajusteRes.status).toBe(201);

    const [loteBanco] = await admin.query(
      `SELECT saldo_atual FROM lotes WHERE id = $1::uuid`,
      [loteId],
    );
    expect(Number(loteBanco.saldo_atual)).toBe(80);

    const movs = await admin.query(
      `SELECT tipo_movimentacao, quantidade, saldo_anterior, saldo_posterior
         FROM movimentacoes_estoque
        WHERE lote_id = $1::uuid`,
      [loteId],
    );
    expect(movs).toHaveLength(1);
    expect(movs[0]).toMatchObject({
      tipo_movimentacao: "AJUSTE_SAIDA",
      quantidade: 20,
      saldo_anterior: 100,
      saldo_posterior: 80,
    });
  });
});
