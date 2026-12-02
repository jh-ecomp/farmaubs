import { DataSource } from "typeorm";
import { TransactionContext } from "../../src/common/transaction/transaction-context.service";
import { InventarioHomologacaoPgRepository } from "../../src/modules/inventario/infrastructure/adapters/inventario-homologacao-pg.repository";
import { adminDatabaseUrl, appDatabaseUrl } from "../test-db";

const uid = (sufixo: string): string =>
  `af000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;
const MUN = uid("a");
const UBS = uid("a1");
const FAB = uid("d1");
const PROD = uid("c1");
const USER = uid("e1");
const EMAIL = "rollback@inventario-homolog-int.test";

describe("IN-04 — Atomicidade e Rollback Transacional da Homologação (Camada B)", () => {
  let admin: DataSource;
  let appDs: DataSource;
  let lote1Id: string;
  let lote2Id: string;
  let cicloId: string;

  async function limpar(): Promise<void> {
    await admin.query(`DELETE FROM atas_inventario WHERE municipio_id = $1`, [
      MUN,
    ]);
    await admin.query(`DELETE FROM inventario_itens WHERE municipio_id = $1`, [
      MUN,
    ]);
    await admin.query(`DELETE FROM ciclos_inventario WHERE municipio_id = $1`, [
      MUN,
    ]);
    await admin.query(
      `DELETE FROM movimentacoes_estoque WHERE municipio_id = $1`,
      [MUN],
    );
    await admin.query(`DELETE FROM lotes WHERE municipio_id = $1`, [MUN]);
    await admin.query(`DELETE FROM user_units WHERE usuario_id = $1`, [USER]);
    await admin.query(`DELETE FROM users WHERE id = $1`, [USER]);
    await admin.query(`DELETE FROM unidades_saude WHERE id = $1`, [UBS]);
    await admin.query(`DELETE FROM municipios WHERE id = $1`, [MUN]);
    await admin.query(`DELETE FROM produtos WHERE id = $1`, [PROD]);
    await admin.query(`DELETE FROM fabricantes WHERE id = $1`, [FAB]);
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    appDs = new DataSource({ type: "postgres", url: appDatabaseUrl() });
    await admin.initialize();
    await appDs.initialize();
    await limpar();

    const [perfil] = await admin.query(
      `SELECT id FROM perfis WHERE codigo = 'FARMACEUTICO_RESPONSAVEL'`,
    );
    await admin.query(
      `INSERT INTO municipios (id, nome, uf, codigo_ibge) VALUES ($1, 'Mun Rollback', 'PI', '9900071')`,
      [MUN],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome) VALUES ($1, $2, 'UBS Rollback')`,
      [UBS, MUN],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia) VALUES ($1, 'Fab Rollback', 'Fab RB')`,
      [FAB],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo)
       VALUES ($1, 'Dipirona Rollback', 'Dipirona', '500mg', 'GERAL', true)`,
      [PROD],
    );
    await admin.query(
      `INSERT INTO users (id, municipio_id, nome_completo, email, senha_hash, perfil_id, ativo, deve_trocar_senha, tentativas_login_falhas, senha_atualizada_em)
       VALUES ($1, $2, 'Farma Rollback', $3, 'hash', $4, true, false, 0, now())`,
      [USER, MUN, EMAIL, perfil.id],
    );

    const [l1] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'RB-01', '2029-12-31', 50, 'ATIVO') RETURNING id`,
      [MUN, UBS, PROD, FAB],
    );
    const [l2] = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, 'RB-02', '2029-12-31', 40, 'ATIVO') RETURNING id`,
      [MUN, UBS, PROD, FAB],
    );
    lote1Id = l1.id;
    lote2Id = l2.id;

    const [c] = await admin.query(
      `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
       VALUES ($1, $2, $3, 'INV-2026/99', 'EM_ANDAMENTO') RETURNING id`,
      [MUN, UBS, USER],
    );
    cicloId = c.id;

    // Lote 1 válido (+5), Lote 2 com quantidade_fisica negativa (-10) para violar chk_lotes_saldo_nao_negativo no meio da transação
    await admin.query(
      `INSERT INTO inventario_itens
         (ciclo_id, municipio_id, ubs_id, produto_id, lote_id, quantidade_teorica, quantidade_fisica, motivo_divergencia, justificativa_divergencia)
       VALUES
         ($1, $2, $3, $4, $5, 50, 55, 'ERRO_DIGITACAO', 'Ajuste positivo valido'),
         ($1, $2, $3, $4, $6, 40, -10, 'EXTRAVIO', 'Forca falha de constraint no segundo lote')`,
      [cicloId, MUN, UBS, PROD, lote1Id, lote2Id],
    );
  });

  afterAll(async () => {
    if (appDs?.isInitialized) await appDs.destroy();
    if (admin?.isInitialized) {
      await limpar();
      await admin.destroy();
    }
  });

  it("reverte integralmente lotes, movimentacoes_estoque, ciclo e ata se ocorrer falha no meio do ajuste", async () => {
    const txCtx = new TransactionContext(appDs);
    const repo = new InventarioHomologacaoPgRepository(txCtx);

    await expect(
      appDs.transaction(async (manager) => {
        await manager.query(`SELECT set_config('app.municipio_id', $1, true)`, [
          MUN,
        ]);
        await txCtx.run(manager.queryRunner!, () =>
          repo.homologarCicloAtomico({
            cicloId,
            usuarioId: USER,
            unidadeIds: [UBS],
          }),
        );
      }),
    ).rejects.toThrow(/chk_lotes_saldo_nao_negativo/);

    const saldos = await admin.query(
      `SELECT id, saldo_atual FROM lotes WHERE id = ANY($1::uuid[]) ORDER BY numero_lote ASC`,
      [[lote1Id, lote2Id]],
    );
    expect(saldos).toEqual([
      { id: lote1Id, saldo_atual: 50 },
      { id: lote2Id, saldo_atual: 40 },
    ]);

    const [ciclo] = await admin.query(
      `SELECT status FROM ciclos_inventario WHERE id = $1::uuid`,
      [cicloId],
    );
    expect(ciclo.status).toBe("EM_ANDAMENTO");

    const movs = await admin.query(
      `SELECT id FROM movimentacoes_estoque WHERE documento_referencia_id = $1::uuid`,
      [cicloId],
    );
    expect(movs).toHaveLength(0);

    const atas = await admin.query(
      `SELECT id FROM atas_inventario WHERE ciclo_id = $1::uuid`,
      [cicloId],
    );
    expect(atas).toHaveLength(0);
  });

  it("calcula tipo e quantidade da movimentacao pelo delta real quando saldo_atual mudou apos o snapshot", async () => {
    const txCtx = new TransactionContext(appDs);
    const repo = new InventarioHomologacaoPgRepository(txCtx);

    // Simula movimentacao concorrente entre snapshot (teorico=50) e homologacao (saldo_atual=60, fisico=55)
    // Divergencia de inventario é +5 (55 - 50), mas delta real no saldo do lote é -5 (55 - 60) -> AJUSTE_SAIDA_INVENTARIO
    await admin.query(`UPDATE lotes SET saldo_atual = 60 WHERE id = $1::uuid`, [
      lote1Id,
    ]);
    await admin.query(
      `UPDATE inventario_itens SET quantidade_fisica = 40, motivo_divergencia = null, justificativa_divergencia = null
        WHERE ciclo_id = $1::uuid AND lote_id = $2::uuid`,
      [cicloId, lote2Id],
    );

    const resultado = await appDs.transaction(async (manager) => {
      await manager.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        MUN,
      ]);
      return txCtx.run(manager.queryRunner!, () =>
        repo.homologarCicloAtomico({
          cicloId,
          usuarioId: USER,
          unidadeIds: [UBS],
        }),
      );
    });

    expect(resultado.status).toBe("HOMOLOGADO");
    const [mov] = await admin.query(
      `SELECT tipo_movimentacao, quantidade, saldo_anterior, saldo_posterior
         FROM movimentacoes_estoque
        WHERE documento_referencia_id = $1::uuid AND lote_id = $2::uuid`,
      [cicloId, lote1Id],
    );
    expect(mov).toEqual({
      tipo_movimentacao: "AJUSTE_SAIDA_INVENTARIO",
      quantidade: 5,
      saldo_anterior: 60,
      saldo_posterior: 55,
    });
  });
});
