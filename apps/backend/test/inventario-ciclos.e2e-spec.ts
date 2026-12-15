import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { Server } from "node:http";
import request from "supertest";
import * as bcrypt from "bcrypt";
import { DataSource } from "typeorm";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { adminDatabaseUrl } from "./test-db";

const uid = (sufixo: string): string =>
  `8f000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;
const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_B1 = uid("b1");
const FABRICANTE = uid("d1");
const PRODUTO = uid("c1");
const USER_FARMA_A = uid("e1");
const USER_GERENTE_A = uid("e2");
const USER_FARMA_B = uid("e3");
const EMAIL_SUFIXO = "@inventario-ciclos-e2e.test";
const SENHA = "Inventario@123456";

describe("IN-02 — API de Ciclos de Inventário (E2E - Camada C)", () => {
  let app: INestApplication;
  let admin: DataSource;
  let tokenFarmaA: string;
  let tokenGerenteA: string;
  let tokenFarmaB: string;
  let loteAtivo1Id: string;
  let loteAtivo2Id: string;

  const server = (): Server => app.getHttpServer() as Server;

  async function login(email: string): Promise<string> {
    const res = await request(server())
      .post("/api/v1/acesso/login")
      .send({ email, senha: SENHA });
    expect(res.status).toBe(200);
    return res.headers.authorization as string;
  }

  async function limpar(): Promise<void> {
    const muns = [MUN_A, MUN_B];
    await admin.query(
      `DELETE FROM atas_inventario WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM inventario_itens WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM ciclos_inventario WHERE municipio_id = ANY($1::uuid[])`,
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
      [UBS_A1, UBS_B1],
    ]);
    await admin.query(`DELETE FROM municipios WHERE id = ANY($1::uuid[])`, [
      muns,
    ]);
    await admin.query(`DELETE FROM produtos WHERE id = $1`, [PRODUTO]);
    await admin.query(`DELETE FROM fabricantes WHERE id = $1`, [FABRICANTE]);
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    await admin.initialize();
    await limpar();

    const [perfilFarma] = await admin.query(
      `SELECT id FROM perfis WHERE codigo = 'FARMACEUTICO_RESPONSAVEL'`,
    );
    const [perfilGerente] = await admin.query(
      `SELECT id FROM perfis WHERE codigo = 'GERENTE'`,
    );

    await admin.query(
      `INSERT INTO municipios (id, nome, uf, codigo_ibge) VALUES
         ($1, 'Município Inv E2E A', 'PI', '9900051'),
         ($2, 'Município Inv E2E B', 'PI', '9900052')`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome) VALUES
         ($1, $3, 'UBS Inv E2E A1'),
         ($2, $4, 'UBS Inv E2E B1')`,
      [UBS_A1, UBS_B1, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Fabricante Inv E2E', 'Fab Inv E2E')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo)
       VALUES ($1, 'Atenolol Inv E2E', 'Atenolol', 'Comprimido 50 mg', 'GERAL', true)`,
      [PRODUTO],
    );

    const hash = await bcrypt.hash(SENHA, 4);
    await admin.query(
      `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id,
                          ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
       VALUES
         ($1, $4, 'Farmacêutico Inv A', $6, $9, $10, true, false, 0, now()),
         ($2, $4, 'Gerente Inv A', $7, $9, $11, true, false, 0, now()),
         ($3, $5, 'Farmacêutico Inv B', $8, $9, $10, true, false, 0, now())`,
      [
        USER_FARMA_A,
        USER_GERENTE_A,
        USER_FARMA_B,
        MUN_A,
        MUN_B,
        `farma-a${EMAIL_SUFIXO}`,
        `gerente-a${EMAIL_SUFIXO}`,
        `farma-b${EMAIL_SUFIXO}`,
        hash,
        perfilFarma.id,
        perfilGerente.id,
      ],
    );
    await admin.query(
      `INSERT INTO user_units (usuario_id, unidade_id, ativo) VALUES
         ($1, $4, true), ($2, $4, true), ($3, $5, true)`,
      [USER_FARMA_A, USER_GERENTE_A, USER_FARMA_B, UBS_A1, UBS_B1],
    );

    // 2 lotes ativos + 1 lote inativo na UBS A1, 1 lote ativo na UBS B1
    const [l1] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'INV-LT-01', '2029-12-31', 100, 'ATIVO') RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    const [l2] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'INV-LT-02', '2029-06-30', 45, 'ATIVO') RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'INV-LT-INAT', '2025-01-01', 10, 'INATIVO')`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'INV-LT-B1', '2029-12-31', 70, 'ATIVO')`,
      [MUN_B, UBS_B1, PRODUTO, FABRICANTE],
    );
    loteAtivo1Id = l1.id;
    loteAtivo2Id = l2.id;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    tokenFarmaA = await login(`farma-a${EMAIL_SUFIXO}`);
    tokenGerenteA = await login(`gerente-a${EMAIL_SUFIXO}`);
    tokenFarmaB = await login(`farma-b${EMAIL_SUFIXO}`);
  });

  afterAll(async () => {
    await app?.close();
    if (admin?.isInitialized) {
      await limpar();
      await admin.destroy();
    }
  });

  it("fluxo completo: sem ativo -> inicia com snapshot fiel -> bloqueia 409 -> consulta ativo/histórico -> RBAC/RLS -> cancela sem alterar saldos", async () => {
    // 1. Sem ciclo ativo
    const semAtivo = await request(server())
      .get("/api/v1/inventario/ciclos/ativo")
      .set("Authorization", tokenFarmaA);
    expect(semAtivo.status).toBe(200);
    expect(semAtivo.body).toEqual({ cicloAtivo: null });

    // 2. RBAC: Gerente não pode iniciar ciclo
    const gerentePost = await request(server())
      .post("/api/v1/inventario/ciclos")
      .set("Authorization", tokenGerenteA)
      .send({ observacoesAbertura: "Tentativa gerente" });
    expect(gerentePost.status).toBe(403);

    // 3. Inicia ciclo com snapshot apenas dos 2 lotes ATIVO da UBS A1
    const criado = await request(server())
      .post("/api/v1/inventario/ciclos")
      .set("Authorization", tokenFarmaA)
      .send({
        observacoesAbertura: "Inventário regular referente a outubro de 2026",
      });
    expect(criado.status).toBe(201);
    expect(criado.body.status).toBe("EM_ANDAMENTO");
    expect(criado.body.totalItens).toBe(2);
    expect(criado.body.itensConferidos).toBe(0);
    expect(criado.body.percentualConcluido).toBe(0);

    const cicloId: string = criado.body.id;

    const itensSnapshot = await admin.query(
      `SELECT lote_id, quantidade_teorica, quantidade_fisica
         FROM inventario_itens
        WHERE ciclo_id = $1::uuid
        ORDER BY quantidade_teorica DESC`,
      [cicloId],
    );
    expect(itensSnapshot).toEqual([
      { lote_id: loteAtivo1Id, quantidade_teorica: 100, quantidade_fisica: null },
      { lote_id: loteAtivo2Id, quantidade_teorica: 45, quantidade_fisica: null },
    ]);

    // 4. Bloqueio 409 ao tentar abrir segundo ciclo ativo na mesma UBS
    const duplicado = await request(server())
      .post("/api/v1/inventario/ciclos")
      .set("Authorization", tokenFarmaA)
      .send({});
    expect(duplicado.status).toBe(409);

    // 5. Gerente pode consultar ciclo ativo e histórico
    const ativoGerente = await request(server())
      .get("/api/v1/inventario/ciclos/ativo")
      .set("Authorization", tokenGerenteA);
    expect(ativoGerente.status).toBe(200);
    expect(ativoGerente.body.cicloAtivo.id).toBe(cicloId);

    const historico = await request(server())
      .get("/api/v1/inventario/ciclos?page=1&limit=10")
      .set("Authorization", tokenGerenteA);
    expect(historico.status).toBe(200);
    expect(historico.body.total).toBe(1);
    expect(historico.body.items[0].id).toBe(cicloId);

    // 6. Isolamento RLS: Farmacêutico do Município B não enxerga nem cancela ciclo do Município A
    const cancelarOutroTenant = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/cancelar`)
      .set("Authorization", tokenFarmaB)
      .send({ motivoCancelamento: "Tentativa indevida de outro município" });
    expect(cancelarOutroTenant.status).toBe(404);

    // 7. Cancelamento exige motivo >= 10 chars
    const motivoCurto = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/cancelar`)
      .set("Authorization", tokenFarmaA)
      .send({ motivoCancelamento: "curto" });
    expect(motivoCurto.status).toBe(400);

    // 8. Cancelamento bem-sucedido não altera saldos dos lotes
    const cancelado = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/cancelar`)
      .set("Authorization", tokenFarmaA)
      .send({
        motivoCancelamento: "Abertura duplicada por engano no início do turno",
      });
    expect(cancelado.status).toBe(200);
    expect(cancelado.body.status).toBe("CANCELADO");

    const saldos = await admin.query(
      `SELECT id, saldo_atual FROM lotes WHERE id = ANY($1::uuid[]) ORDER BY saldo_atual DESC`,
      [[loteAtivo1Id, loteAtivo2Id]],
    );
    expect(saldos).toEqual([
      { id: loteAtivo1Id, saldo_atual: 100 },
      { id: loteAtivo2Id, saldo_atual: 45 },
    ]);

    // 9. Re-cancelar ciclo já cancelado retorna 409
    const recancelar = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/cancelar`)
      .set("Authorization", tokenFarmaA)
      .send({ motivoCancelamento: "Tentativa de cancelar novamente o ciclo" });
    expect(recancelar.status).toBe(409);
  });
});
