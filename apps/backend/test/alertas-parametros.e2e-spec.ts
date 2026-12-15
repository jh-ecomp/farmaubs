import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { Server } from "node:http";
import request from "supertest";
import * as bcrypt from "bcrypt";
import { DataSource } from "typeorm";
import {
  PADROES_PARAMETROS_UBS,
  PerfilCodigo,
  TipoOperacaoAuditoria,
  type AtualizarParametrosOperacionaisComando,
} from "@farmaubs/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { adminDatabaseUrl } from "./test-db";

/**
 * AL-02 (#317) - Camada C: GET e PUT /api/v1/alertas/parametros de ponta a ponta
 * (guards, validação, casos de uso, PostgreSQL com RLS, sincronização do CAF e auditoria).
 */

const uid = (sufixo: string): string =>
  `8a000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;

const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_A2 = uid("a2");
const UBS_B1 = uid("b1");

const USER_RESPONSAVEL = uid("e1");
const USER_RESIDENTE = uid("e2");
const USER_GERENTE = uid("e3");
const USER_ADMIN = uid("e4");

const EMAIL_SUFIXO = "@alertas-parametros-e2e.test";
const SENHA_PADRAO = "Alertas@123456";

const USUARIOS_TESTE = [
  {
    id: USER_RESPONSAVEL,
    perfil: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    nome: "Responsável Alertas E2E",
    email: `responsavel${EMAIL_SUFIXO}`,
  },
  {
    id: USER_RESIDENTE,
    perfil: PerfilCodigo.FARMACEUTICO_RESIDENTE,
    nome: "Residente Alertas E2E",
    email: `residente${EMAIL_SUFIXO}`,
  },
  {
    id: USER_GERENTE,
    perfil: PerfilCodigo.GERENTE,
    nome: "Gerente Alertas E2E",
    email: `gerente${EMAIL_SUFIXO}`,
  },
  {
    id: USER_ADMIN,
    perfil: PerfilCodigo.ADMINISTRADOR,
    nome: "Admin Alertas E2E",
    email: `admin${EMAIL_SUFIXO}`,
  },
] as const;

const PAYLOAD_VALIDO: AtualizarParametrosOperacionaisComando = {
  limiarVencimentoDias: 120,
  estoqueSegurancaDias: 10,
  cafLeadTimeDays: 20,
  janelaConsumoDias: 60,
  notificarEmailVencimento: false,
  notificarEmailRuptura: true,
};

describe("GET/PUT /api/v1/alertas/parametros (E2E - camada C)", () => {
  let app: INestApplication;
  let admin: DataSource;
  const tokens = new Map<PerfilCodigo, string>();

  const server = (): Server => app.getHttpServer() as Server;

  async function login(email: string, senha: string): Promise<string> {
    const res = await request(server())
      .post("/api/v1/acesso/login")
      .send({ email, senha });
    expect(res.status).toBe(200);
    const token = res.headers.authorization;
    expect(token).toMatch(/^Bearer [0-9a-f]{64}$/);
    return token as string;
  }

  const obterParametros = (token: string | null, ubsId?: string) => {
    const req = request(server()).get("/api/v1/alertas/parametros");
    if (token) req.set("Authorization", token);
    if (ubsId) req.set("x-unidade-id", ubsId);
    return req;
  };

  const atualizarParametros = (
    token: string | null,
    corpo: Record<string, unknown>,
    ubsId?: string,
  ) => {
    const req = request(server()).put("/api/v1/alertas/parametros");
    if (token) req.set("Authorization", token);
    if (ubsId) req.set("x-unidade-id", ubsId);
    return req.send(corpo);
  };

  async function limparEstadoMutavel(): Promise<void> {
    const muns = [MUN_A, MUN_B];
    const userIds = USUARIOS_TESTE.map((u) => u.id);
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
      `DELETE FROM audit_logs WHERE usuario_executor_id = ANY($1::uuid[]) OR usuario_alvo_id = ANY($1::uuid[])`,
      [userIds],
    );
    await admin.query(
      `UPDATE unidades_saude SET caf_lead_time_days = 15 WHERE id = ANY($1::uuid[])`,
      [[UBS_A1, UBS_A2, UBS_B1]],
    );
  }

  async function limparTudo(): Promise<void> {
    const muns = [MUN_A, MUN_B];
    await limparEstadoMutavel();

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
    await admin.query(`DELETE FROM unidades_saude WHERE id = ANY($1::uuid[])`, [
      [UBS_A1, UBS_A2, UBS_B1],
    ]);
    await admin.query(`DELETE FROM municipios WHERE id = ANY($1::uuid[])`, [
      muns,
    ]);
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    await admin.initialize();
    await limparTudo();

    const perfisRows: Array<{ id: string; codigo: string }> = await admin.query(
      `SELECT id, codigo FROM perfis`,
    );
    const perfilPorCodigo = new Map(perfisRows.map((p) => [p.codigo, p.id]));

    await admin.query(
      `INSERT INTO municipios (id, nome, uf, codigo_ibge) VALUES
         ($1, 'Município Alertas E2E A', 'PI', '9900041'),
         ($2, 'Município Alertas E2E B', 'PI', '9900042')`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome, caf_lead_time_days) VALUES
         ($1, $4, 'UBS Alertas E2E A1', 15),
         ($2, $4, 'UBS Alertas E2E A2', 15),
         ($3, $5, 'UBS Alertas E2E B1', 15)`,
      [UBS_A1, UBS_A2, UBS_B1, MUN_A, MUN_B],
    );

    const senhaHash = await bcrypt.hash(SENHA_PADRAO, 4);
    for (const u of USUARIOS_TESTE) {
      await admin.query(
        `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id,
                            ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
         VALUES ($1, $2, $3, $4, $5, $6, true, false, 0, now())`,
        [u.id, MUN_A, u.nome, u.email, senhaHash, perfilPorCodigo.get(u.perfil)],
      );
      await admin.query(
        `INSERT INTO user_units (usuario_id, unidade_id, ativo) VALUES ($1, $2, true)`,
        [u.id, UBS_A1],
      );
    }

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    for (const u of USUARIOS_TESTE) {
      tokens.set(u.perfil, await login(u.email, SENHA_PADRAO));
    }
  });

  afterEach(async () => {
    await limparEstadoMutavel();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (admin?.isInitialized) {
      await limparTudo();
      await admin.destroy();
    }
  });

  it.each([
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  ])("GET 200: perfil %s consulta os parâmetros da UBS", async (perfil) => {
    const res = await obterParametros(tokens.get(perfil)!, UBS_A1);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ...PADROES_PARAMETROS_UBS,
      ubsId: UBS_A1,
      ubsNome: "UBS Alertas E2E A1",
      pontoPedidoDias: 22,
      atualizadoEm: null,
      atualizadoPorNome: null,
    });
  });

  it.each([PerfilCodigo.FARMACEUTICO_RESPONSAVEL, PerfilCodigo.ADMINISTRADOR])(
    "PUT 200: perfil %s atualiza os parâmetros da UBS",
    async (perfil) => {
      const res = await atualizarParametros(
        tokens.get(perfil)!,
        { ...PAYLOAD_VALIDO },
        UBS_A1,
      );

      expect(res.status).toBe(200);
      expect(res.body.parametros).toMatchObject({
        ...PAYLOAD_VALIDO,
        ubsId: UBS_A1,
        ubsNome: "UBS Alertas E2E A1",
        pontoPedidoDias: 30,
      });
      expect(res.body.parametros.atualizadoEm).toEqual(expect.any(String));
    },
  );

  it.each([PerfilCodigo.FARMACEUTICO_RESIDENTE, PerfilCodigo.GERENTE])(
    "PUT 403: perfil %s não pode alterar parâmetros (NF009)",
    async (perfil) => {
      const res = await atualizarParametros(
        tokens.get(perfil)!,
        { ...PAYLOAD_VALIDO },
        UBS_A1,
      );

      expect(res.status).toBe(403);
      const linhas = await admin.query(
        `SELECT 1 FROM parametros_operacionais_ubs WHERE ubs_id = $1::uuid`,
        [UBS_A1],
      );
      expect(linhas).toHaveLength(0);
    },
  );

  it.each([
    ["limiarVencimentoDias = 5", { ...PAYLOAD_VALIDO, limiarVencimentoDias: 5 }],
    ["cafLeadTimeDays = 0", { ...PAYLOAD_VALIDO, cafLeadTimeDays: 0 }],
  ])(
    "PUT 400: rejeita %s fora das faixas do shared",
    async (_caso, corpo) => {
      const res = await atualizarParametros(
        tokens.get(PerfilCodigo.ADMINISTRADOR)!,
        corpo,
        UBS_A1,
      );

      expect(res.status).toBe(400);
      const linhas = await admin.query(
        `SELECT 1 FROM parametros_operacionais_ubs WHERE ubs_id = $1::uuid`,
        [UBS_A1],
      );
      expect(linhas).toHaveLength(0);
    },
  );

  it("PUT 200: resposta contém resumoRecalculo e grava audit_logs com ATUALIZACAO_PARAMETROS_UBS e before/after", async () => {
    const res = await atualizarParametros(
      tokens.get(PerfilCodigo.FARMACEUTICO_RESPONSAVEL)!,
      { ...PAYLOAD_VALIDO },
      UBS_A1,
    );

    expect(res.status).toBe(200);
    expect(res.body.resumoRecalculo).toEqual({
      alertasAbertos: expect.any(Number),
      alertasResolvidos: expect.any(Number),
      totalAtivos: expect.any(Number),
    });

    const ubsRows = await admin.query(
      `SELECT caf_lead_time_days FROM unidades_saude WHERE id = $1::uuid`,
      [UBS_A1],
    );
    expect(Number(ubsRows[0].caf_lead_time_days)).toBe(20);

    const auditRows = await admin.query(
      `SELECT usuario_executor_id, usuario_alvo_id, tipo_operacao, detalhes
         FROM audit_logs
        WHERE usuario_executor_id = $1::uuid
        ORDER BY created_at`,
      [USER_RESPONSAVEL],
    );
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      usuario_executor_id: USER_RESPONSAVEL,
      usuario_alvo_id: USER_RESPONSAVEL,
      tipo_operacao: TipoOperacaoAuditoria.ATUALIZACAO_PARAMETROS_UBS,
      detalhes: {
        ubsId: UBS_A1,
        municipioId: MUN_A,
        linhaExistia: false,
        before: { ...PADROES_PARAMETROS_UBS, cafLeadTimeDays: 15 },
        after: PAYLOAD_VALIDO,
      },
    });
  });

  it("401: sem token de sessão", async () => {
    expect((await obterParametros(null, UBS_A1)).status).toBe(401);
    expect(
      (await atualizarParametros(null, { ...PAYLOAD_VALIDO }, UBS_A1)).status,
    ).toBe(401);
  });

  it("403/404: isola UBS sem vínculo e UBS de outro município (RLS)", async () => {
    const resOutraUbs = await obterParametros(
      tokens.get(PerfilCodigo.FARMACEUTICO_RESPONSAVEL)!,
      UBS_A2,
    );
    expect(resOutraUbs.status).toBe(403);

    const resOutroMun = await obterParametros(
      tokens.get(PerfilCodigo.ADMINISTRADOR)!,
      UBS_B1,
    );
    expect(resOutroMun.status).toBe(404);
  });
});
