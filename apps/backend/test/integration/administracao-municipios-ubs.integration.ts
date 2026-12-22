import { DataSource, QueryRunner } from "typeorm";
import { adminDatabaseUrl, appDatabaseUrl } from "../test-db";

/**
 * [AC-32 / RF026 / ADR-016 / ADR-030 Camada B]: Teste de integração com PostgreSQL 18 real
 * validando RLS em `unidades_saude` (`app.is_admin = 'true'` vs tenant comum), soft delete
 * (`ativo = false/true`) e unicidade de `codigo_ibge` em `municipios`.
 */
describe("Administração — Municípios e UBSs com RLS e Soft Delete (AC-32)", () => {
  let admin: DataSource;
  let app: DataSource;

  const IBGE_TESTE_A = "9900001";
  const IBGE_TESTE_B = "9900002";

  async function withContext(
    ctx: { municipioId?: string; isAdmin?: boolean },
    run: (qr: QueryRunner) => Promise<void>,
  ): Promise<void> {
    const qr = app.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query("SELECT set_config('app.is_admin', $1, true)", [
        ctx.isAdmin ? "true" : "false",
      ]);
      await qr.query("SELECT set_config('app.municipio_id', $1, true)", [
        ctx.municipioId ?? "",
      ]);
      await run(qr);
      await qr.commitTransaction();
    } catch (error) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await qr.release();
    }
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    app = new DataSource({ type: "postgres", url: appDatabaseUrl() });
    await admin.initialize();
    await app.initialize();

    await admin.query(
      `DELETE FROM unidades_saude WHERE municipio_id IN (SELECT id FROM municipios WHERE codigo_ibge IN ($1, $2))`,
      [IBGE_TESTE_A, IBGE_TESTE_B],
    );
    await admin.query(`DELETE FROM municipios WHERE codigo_ibge IN ($1, $2)`, [
      IBGE_TESTE_A,
      IBGE_TESTE_B,
    ]);
  });

  afterAll(async () => {
    await admin.query(
      `DELETE FROM unidades_saude WHERE municipio_id IN (SELECT id FROM municipios WHERE codigo_ibge IN ($1, $2))`,
      [IBGE_TESTE_A, IBGE_TESTE_B],
    );
    await admin.query(`DELETE FROM municipios WHERE codigo_ibge IN ($1, $2)`, [
      IBGE_TESTE_A,
      IBGE_TESTE_B,
    ]);
    await app.destroy();
    await admin.destroy();
  });

  it("deve permitir ao administrador criar municípios, validar unicidade de IBGE e gerenciar UBSs multi-tenant com RLS", async () => {
    let municipioAId = "";
    let municipioBId = "";
    let ubsAId = "";

    // 1. Admin cria dois municípios e valida default ativo=true
    await withContext({ isAdmin: true }, async (qr) => {
      const [mA] = await qr.query(
        `INSERT INTO municipios (nome, uf, codigo_ibge) VALUES ($1, $2, $3) RETURNING id, ativo`,
        ["Cidade AC32 Alpha", "PI", IBGE_TESTE_A],
      );
      const [mB] = await qr.query(
        `INSERT INTO municipios (nome, uf, codigo_ibge) VALUES ($1, $2, $3) RETURNING id, ativo`,
        ["Cidade AC32 Beta", "CE", IBGE_TESTE_B],
      );
      municipioAId = mA.id;
      municipioBId = mB.id;
      expect(mA.ativo).toBe(true);
      expect(mB.ativo).toBe(true);
    });

    // 2. Constraint UNIQUE impede duplicação de codigo_ibge
    await expect(
      withContext({ isAdmin: true }, async (qr) => {
        await qr.query(
          `INSERT INTO municipios (nome, uf, codigo_ibge) VALUES ($1, $2, $3)`,
          ["Cidade Duplicada", "PI", IBGE_TESTE_A],
        );
      }),
    ).rejects.toThrow(/municipios_codigo_ibge_key|duplicate key/i);

    // 3. Admin cria UBS no município A com caf_lead_time_days e ativo default=true
    await withContext({ isAdmin: true }, async (qr) => {
      const [ubs] = await qr.query(
        `INSERT INTO unidades_saude (municipio_id, nome, endereco, responsavel_tecnico)
         VALUES ($1, $2, $3, $4)
         RETURNING id, caf_lead_time_days, ativo`,
        [municipioAId, "UBS AC32 Centro", "Rua 1, 100", "Dra. Ana"],
      );
      ubsAId = ubs.id;
      expect(ubs.caf_lead_time_days).toBe(15);
      expect(ubs.ativo).toBe(true);
    });

    // 4. Usuário comum do município B NÃO enxerga UBS do município A (RLS)
    await withContext({ isAdmin: false, municipioId: municipioBId }, async (qr) => {
      const rows = await qr.query(
        `SELECT id FROM unidades_saude WHERE id = $1`,
        [ubsAId],
      );
      expect(rows).toHaveLength(0);
    });

    // 5. Usuário comum do município B NÃO consegue criar UBS no município A (RLS WITH CHECK)
    await expect(
      withContext({ isAdmin: false, municipioId: municipioBId }, async (qr) => {
        await qr.query(
          `INSERT INTO unidades_saude (municipio_id, nome) VALUES ($1, $2)`,
          [municipioAId, "UBS Cross-Tenant Indevida"],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    // 6. Admin inativa UBS (soft delete) e consulta operacional filtra inativos
    await withContext({ isAdmin: true }, async (qr) => {
      await qr.query(
        `UPDATE unidades_saude SET ativo = false WHERE id = $1`,
        [ubsAId],
      );
      const ativas = await qr.query(
        `SELECT id FROM unidades_saude WHERE municipio_id = $1 AND ativo = true`,
        [municipioAId],
      );
      const todas = await qr.query(
        `SELECT id, ativo FROM unidades_saude WHERE municipio_id = $1`,
        [municipioAId],
      );
      expect(ativas).toHaveLength(0);
      expect(todas).toHaveLength(1);
      expect(todas[0].ativo).toBe(false);
    });
  });
});
