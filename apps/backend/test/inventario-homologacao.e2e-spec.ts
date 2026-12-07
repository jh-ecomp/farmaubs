import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { Server } from "node:http";
import request from "supertest";
import * as bcrypt from "bcrypt";
import * as ExcelJS from "exceljs";
import { DataSource } from "typeorm";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { adminDatabaseUrl } from "./test-db";

const uid = (sufixo: string): string =>
  `bf000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;
const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_B1 = uid("b1");
const FABRICANTE = uid("d1");
const PRODUTO = uid("c1");
const USER_FARMA_A = uid("e1");
const USER_GERENTE_A = uid("e2");
const USER_FARMA_B = uid("e3");
const EMAIL_SUFIXO = "@inventario-homolog-e2e.test";
const SENHA = "Inventario@123456";

describe("IN-04 — API de Homologação, Ata Oficial e Exportação .xlsx (E2E - Camada C)", () => {
  let app: INestApplication;
  let admin: DataSource;
  let tokenFarmaA: string;
  let tokenGerenteA: string;
  let tokenFarmaB: string;
  let lote1Id: string;
  let lote2Id: string;
  let lote3Id: string;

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
         ($1, 'Parnaíba Homolog A', 'PI', '9900081'),
         ($2, 'Teresina Homolog B', 'PI', '9900082')`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome, endereco) VALUES
         ($1, $3, 'UBS Homolog A1', 'Praça da Graça, 100'),
         ($2, $4, 'UBS Homolog B1', 'Av. Central, 200')`,
      [UBS_A1, UBS_B1, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Eurofarma Homolog', 'Eurofarma')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo)
       VALUES ($1, 'Losartana Homolog', 'Losartana Potássica', 'Comprimido 50 mg', 'GERAL', true)`,
      [PRODUTO],
    );

    const hash = await bcrypt.hash(SENHA, 4);
    await admin.query(
      `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id,
                          ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
       VALUES
         ($1, $4, 'Dra. Farmacêutica A', $6, $9, $10, true, false, 0, now()),
         ($2, $4, 'Gerente Homolog A', $7, $9, $11, true, false, 0, now()),
         ($3, $5, 'Dr. Farmacêutico B', $8, $9, $10, true, false, 0, now())`,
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

    const [l1] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'HM-SOBRA', '2029-12-31', 100, 'ATIVO') RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    const [l2] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'HM-FALTA', '2029-06-30', 80, 'ATIVO') RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    const [l3] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'HM-OK', '2029-09-30', 50, 'ATIVO') RETURNING id`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );
    lote1Id = l1.id;
    lote2Id = l2.id;
    lote3Id = l3.id;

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

  it("fluxo completo: bloqueio 422 -> homologação atômica com ajustes e auditoria -> Ata SHA-256 -> download .xlsx -> RBAC e RLS", async () => {
    const aberto = await request(server())
      .post("/api/v1/inventario/ciclos")
      .set("Authorization", tokenFarmaA)
      .send({});
    expect(aberto.status).toBe(201);
    const cicloId: string = aberto.body.id;

    // 1. Bloqueio 422 com 3 itens pendentes de contagem
    const bloqueioPendentes = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/homologar`)
      .set("Authorization", tokenFarmaA);
    expect(bloqueioPendentes.status).toBe(422);
    expect(bloqueioPendentes.body.message).toContain(
      "3 itens pendentes de contagem física",
    );
    expect(bloqueioPendentes.body.itensPendentesIds).toHaveLength(3);

    const mapa = await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/divergencias`)
      .set("Authorization", tokenFarmaA);
    const itemSobra = mapa.body.items.find(
      (i: { numeroLote: string }) => i.numeroLote === "HM-SOBRA",
    );
    const itemFalta = mapa.body.items.find(
      (i: { numeroLote: string }) => i.numeroLote === "HM-FALTA",
    );
    const itemOk = mapa.body.items.find(
      (i: { numeroLote: string }) => i.numeroLote === "HM-OK",
    );

    // 2. Registra 100% das contagens em lote mas deixa falta sem justificativa -> bloqueio 422
    await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/contagens-lote`)
      .set("Authorization", tokenFarmaA)
      .send({
        itens: [
          {
            itemId: itemSobra.id,
            quantidadeFisica: 112,
            motivoDivergencia: "DISPENSA_NAO_EFETIVADA",
            justificativaDivergencia: "Paciente não retirou a receita separada",
          },
          { itemId: itemFalta.id, quantidadeFisica: 75 },
          { itemId: itemOk.id, quantidadeFisica: 50 },
        ],
      })
      .expect(200);

    const bloqueioJust = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/homologar`)
      .set("Authorization", tokenFarmaA);
    expect(bloqueioJust.status).toBe(422);
    expect(bloqueioJust.body.itensSemJustificativaIds).toEqual([itemFalta.id]);

    // 3. Justifica a falta com OUTROS >= 15 chars
    await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/itens/${itemFalta.id}/contagem`)
      .set("Authorization", tokenFarmaA)
      .send({
        quantidadeFisica: 75,
        motivoDivergencia: "OUTROS",
        justificativaDivergencia:
          "Diferença decorrente de transferência emergencial ainda não lançada",
      })
      .expect(200);

    // 4. RBAC: Gerente não pode homologar (403)
    await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/homologar`)
      .set("Authorization", tokenGerenteA)
      .expect(403);

    // 5. Homologação atômica (200)
    const hom = await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/homologar`)
      .set("Authorization", tokenFarmaA);
    expect(hom.status).toBe(200);
    expect(hom.body.status).toBe("HOMOLOGADO");
    expect(hom.body.ata.numeroAta).toMatch(/^ATA-INV-\d{4}\/001$/);
    expect(hom.body.ata.hashIntegridade).toMatch(/^[0-9a-f]{64}$/);
    expect(hom.body.ata.totalItensConferidos).toBe(3);
    expect(hom.body.ata.totalItensComDivergencia).toBe(2);
    expect(hom.body.ata.totalUnidadesSobra).toBe(12);
    expect(hom.body.ata.totalUnidadesFalta).toBe(5);

    // Confere saldos ajustados e movimentações de auditoria no banco
    const saldos = await admin.query(
      `SELECT id, saldo_atual FROM lotes WHERE id = ANY($1::uuid[])`,
      [[lote1Id, lote2Id, lote3Id]],
    );
    const byId = Object.fromEntries(
      saldos.map((s: { id: string; saldo_atual: number }) => [
        s.id,
        Number(s.saldo_atual),
      ]),
    );
    expect(byId[lote1Id]).toBe(112);
    expect(byId[lote2Id]).toBe(75);
    expect(byId[lote3Id]).toBe(50);

    const movs = await admin.query(
      `SELECT tipo_movimentacao, quantidade, saldo_anterior, saldo_posterior
         FROM movimentacoes_estoque
        WHERE documento_referencia_id = $1::uuid
        ORDER BY tipo_movimentacao ASC`,
      [cicloId],
    );
    expect(movs).toEqual([
      {
        tipo_movimentacao: "AJUSTE_ENTRADA_INVENTARIO",
        quantidade: 12,
        saldo_anterior: 100,
        saldo_posterior: 112,
      },
      {
        tipo_movimentacao: "AJUSTE_SAIDA_INVENTARIO",
        quantidade: 5,
        saldo_anterior: 80,
        saldo_posterior: 75,
      },
    ]);

    // 6. Re-homologar retorna 409
    await request(server())
      .post(`/api/v1/inventario/ciclos/${cicloId}/homologar`)
      .set("Authorization", tokenFarmaA)
      .expect(409);

    // 7. Consulta da Ata Oficial (Gerente tem permissão de leitura)
    const ataRes = await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/ata`)
      .set("Authorization", tokenGerenteA);
    expect(ataRes.status).toBe(200);
    expect(ataRes.body.numeroAta).toBe(hom.body.ata.numeroAta);
    expect(ataRes.body.itensDivergentes).toHaveLength(2);
    expect(ataRes.body.resumo.saldoFisicoTotal).toBe(237);

    // 8. Exportação .xlsx válida e legível via ExcelJS
    const xlsxRes = await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/exportar-xlsx`)
      .set("Authorization", tokenGerenteA)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxRes.body);
    const sheet = wb.getWorksheet("Inventário Mensal");
    expect(sheet).toBeDefined();
    expect(sheet!.rowCount).toBeGreaterThanOrEqual(10);

    // 9. RLS: Município B recebe 404 na Ata e no .xlsx
    await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/ata`)
      .set("Authorization", tokenFarmaB)
      .expect(404);
    await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/exportar-xlsx`)
      .set("Authorization", tokenFarmaB)
      .expect(404);
  });
});
