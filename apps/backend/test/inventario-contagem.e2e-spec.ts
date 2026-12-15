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
  `9f000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;
const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_B1 = uid("b1");
const FABRICANTE = uid("d1");
const PRODUTO = uid("c1");
const USER_FARMA_A = uid("e1");
const USER_GERENTE_A = uid("e2");
const USER_FARMA_B = uid("e3");
const EMAIL_SUFIXO = "@inventario-contagem-e2e.test";
const SENHA = "Inventario@123456";

describe("IN-03 — API de Contagem, Divergências e Justificativas (E2E - Camada C)", () => {
  let app: INestApplication;
  let admin: DataSource;
  let tokenFarmaA: string;
  let tokenGerenteA: string;
  let tokenFarmaB: string;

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
         ($1, 'Município Contagem A', 'PI', '9900061'),
         ($2, 'Município Contagem B', 'PI', '9900062')`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome) VALUES
         ($1, $3, 'UBS Contagem A1'),
         ($2, $4, 'UBS Contagem B1')`,
      [UBS_A1, UBS_B1, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Fabricante Contagem', 'Fab Contagem')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo)
       VALUES ($1, 'Atenolol Contagem', 'Atenolol', 'Comprimido 50 mg', 'GERAL', true)`,
      [PRODUTO],
    );

    const hash = await bcrypt.hash(SENHA, 4);
    await admin.query(
      `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id,
                          ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
       VALUES
         ($1, $4, 'Farmacêutico Cont A', $6, $9, $10, true, false, 0, now()),
         ($2, $4, 'Gerente Cont A', $7, $9, $11, true, false, 0, now()),
         ($3, $5, 'Farmacêutico Cont B', $8, $9, $10, true, false, 0, now())`,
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

    await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES
         ($1, $2, $3, $4, 'LT-ATENOLOL-01', '2029-12-31', 90, 'ATIVO'),
         ($1, $2, $3, $4, 'LT-ATENOLOL-02', '2029-06-30', 50, 'ATIVO')`,
      [MUN_A, UBS_A1, PRODUTO, FABRICANTE],
    );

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

  it("fluxo completo: contagem individual, rejeição OUTROS < 15 chars, limpeza em divergência 0, autosave em lote, filtros do mapa, RBAC e RLS", async () => {
    const aberto = await request(server())
      .post("/api/v1/inventario/ciclos")
      .set("Authorization", tokenFarmaA)
      .send({});
    expect(aberto.status).toBe(201);
    const cicloId: string = aberto.body.id;

    // Consulta inicial do mapa para obter os 2 itens
    const mapaInicial = await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/divergencias`)
      .set("Authorization", tokenFarmaA);
    expect(mapaInicial.status).toBe(200);
    expect(mapaInicial.body.totalItens).toBe(2);
    const item90 = mapaInicial.body.items.find(
      (i: { numeroLote: string }) => i.numeroLote === "LT-ATENOLOL-01",
    );
    const item50 = mapaInicial.body.items.find(
      (i: { numeroLote: string }) => i.numeroLote === "LT-ATENOLOL-02",
    );

    // 1. Rejeita OUTROS com menos de 15 caracteres (400)
    const outrosCurto = await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/itens/${item90.id}/contagem`)
      .set("Authorization", tokenFarmaA)
      .send({
        quantidadeFisica: 95,
        motivoDivergencia: "OUTROS",
        justificativaDivergencia: "sobra física",
      });
    expect(outrosCurto.status).toBe(400);
    expect(outrosCurto.body.message).toContain("mínimo 15 caracteres");

    // 2. Registra falta (-60) com motivo ENTREGA_CAF_SEM_CONFERENCIA e justificativa válida
    const faltaOk = await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/itens/${item90.id}/contagem`)
      .set("Authorization", tokenFarmaA)
      .send({
        quantidadeFisica: 30,
        motivoDivergencia: "ENTREGA_CAF_SEM_CONFERENCIA",
        justificativaDivergencia:
          "Guia entregue fora do horário sem conferência presencial do farmacêutico",
      });
    expect(faltaOk.status).toBe(200);
    expect(faltaOk.body.divergencia).toBe(-60);
    expect(faltaOk.body.situacao).toBe("JUSTIFICADO");

    // 3. Autosave em lote grava rascunho de divergência no item50 sem justificativa -> PENDENTE_JUSTIFICATIVA
    const loteAutosave = await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/contagens-lote`)
      .set("Authorization", tokenFarmaA)
      .send({
        itens: [{ itemId: item50.id, quantidadeFisica: 55 }],
      });
    expect(loteAutosave.status).toBe(200);
    expect(loteAutosave.body.sincronizados).toBe(1);
    expect(loteAutosave.body.items[0].divergencia).toBe(5);
    expect(loteAutosave.body.items[0].situacao).toBe("PENDENTE_JUSTIFICATIVA");

    // 4. Filtro PENDENTE_JUSTIFICATIVA retorna apenas item50; Gerente consegue consultar
    const pendentes = await request(server())
      .get(
        `/api/v1/inventario/ciclos/${cicloId}/divergencias?filtro=PENDENTE_JUSTIFICATIVA`,
      )
      .set("Authorization", tokenGerenteA);
    expect(pendentes.status).toBe(200);
    expect(pendentes.body.totalDivergentes).toBe(2);
    expect(pendentes.body.totalPendentesJustificativa).toBe(1);
    expect(pendentes.body.items).toHaveLength(1);
    expect(pendentes.body.items[0].id).toBe(item50.id);

    // 5. Corrigir item50 para divergência 0 limpa motivo/justificativa e torna CONFORME
    const conforme = await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/itens/${item50.id}/contagem`)
      .set("Authorization", tokenFarmaA)
      .send({ quantidadeFisica: 50 });
    expect(conforme.status).toBe(200);
    expect(conforme.body.divergencia).toBe(0);
    expect(conforme.body.situacao).toBe("CONFORME");
    expect(conforme.body.motivoDivergencia).toBeNull();

    // 6. RBAC: Gerente recebe 403 ao tentar salvar contagem
    const gerentePut = await request(server())
      .put(`/api/v1/inventario/ciclos/${cicloId}/itens/${item50.id}/contagem`)
      .set("Authorization", tokenGerenteA)
      .send({ quantidadeFisica: 50 });
    expect(gerentePut.status).toBe(403);

    // 7. RLS: Farmacêutico do Município B recebe 404 ao consultar mapa do Município A
    const rlsOutro = await request(server())
      .get(`/api/v1/inventario/ciclos/${cicloId}/divergencias`)
      .set("Authorization", tokenFarmaB);
    expect(rlsOutro.status).toBe(404);
  });
});
