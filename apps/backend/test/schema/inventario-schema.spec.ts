import { DataSource } from "typeorm";
import {
  createTestDataSource,
  resetTestDatabase,
  tableExists,
} from "./schema-harness";

const TABELAS_INVENTARIO = [
  "ciclos_inventario",
  "inventario_itens",
  "atas_inventario",
] as const;

describe("IN-01 — Integridade do Schema de Inventário Mensal (Camada B)", () => {
  let ds: DataSource;
  let municipioParnaibaId: string;
  let municipioOutroId: string;
  let ubsCentroId: string;
  let ubsOutraId: string;
  let usuarioId: string;
  let produtoId: string;
  let loteId: string;

  beforeAll(async () => {
    await resetTestDatabase();
    ds = createTestDataSource();
    await ds.initialize();
    await ds.runMigrations();

    const [parnaiba] = await ds.query(
      `INSERT INTO municipios (nome, uf, codigo_ibge) VALUES ('Parnaíba', 'PI', '2207702') RETURNING id`,
    );
    const [outro] = await ds.query(
      `INSERT INTO municipios (nome, uf, codigo_ibge) VALUES ('Teresina', 'PI', '2211001') RETURNING id`,
    );
    municipioParnaibaId = parnaiba.id;
    municipioOutroId = outro.id;

    const [ubsCentro] = await ds.query(
      `INSERT INTO unidades_saude (municipio_id, nome, endereco, responsavel_tecnico, caf_lead_time_days)
       VALUES ($1, 'UBS Centro', 'Praça da Graça, 100', 'Dra. Ana', 10) RETURNING id`,
      [municipioParnaibaId],
    );
    const [ubsOutra] = await ds.query(
      `INSERT INTO unidades_saude (municipio_id, nome, endereco, responsavel_tecnico, caf_lead_time_days)
       VALUES ($1, 'UBS Teresina Norte', 'Av. Central, 50', 'Dr. Marcos', 10) RETURNING id`,
      [municipioOutroId],
    );
    ubsCentroId = ubsCentro.id;
    ubsOutraId = ubsOutra.id;

    const [perfil] = await ds.query(
      `INSERT INTO perfis (codigo, nome) VALUES ('FARMACEUTICO_RESPONSAVEL', 'Farmacêutico Responsável')
       ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome RETURNING id`,
    );
    const [user] = await ds.query(
      `INSERT INTO users (municipio_id, nome_completo, email, senha_hash, perfil_id, ativo, deve_trocar_senha, tentativas_login_falhas)
       VALUES ($1, 'Farmacêutico IN01', 'farma.in01@farmaubs.test', 'hash', $2, true, false, 0) RETURNING id`,
      [municipioParnaibaId, perfil.id],
    );
    usuarioId = user.id;

    const [prod] = await ds.query(
      `INSERT INTO produtos (nome_comercial, principio_ativo, dosagem, apresentacao, categoria)
       VALUES ('Atenolol', 'Atenolol', '50mg', 'Comprimido', 'GERAL') RETURNING id`,
    );
    produtoId = prod.id;

    const [fab] = await ds.query(
      `INSERT INTO fabricantes (razao_social, nome_fantasia, cnpj)
       VALUES ('EMS S/A', 'EMS', '57507378000365') RETURNING id`,
    );

    const [lote] = await ds.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual)
       VALUES ($1, $2, $3, $4, 'LT-INV-01', '2028-12-31', 90) RETURNING id`,
      [municipioParnaibaId, ubsCentroId, produtoId, fab.id],
    );
    loteId = lote.id;
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it("cria tabelas de inventário e tipos ENUM", async () => {
    for (const tabela of TABELAS_INVENTARIO) {
      expect(await tableExists(ds, tabela)).toBe(true);
    }

    const enums = await ds.query(
      `SELECT typname FROM pg_type WHERE typname IN ('status_ciclo_inventario', 'motivo_divergencia_inventario') ORDER BY typname`,
    );
    expect(enums.map((r: { typname: string }) => r.typname)).toEqual([
      "motivo_divergencia_inventario",
      "status_ciclo_inventario",
    ]);
  });

  it("impõe ciclo único EM_ANDAMENTO por UBS via índice parcial idx_ciclo_ativo_por_ubs", async () => {
    const [ciclo1] = await ds.query(
      `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
       VALUES ($1, $2, $3, 'INV-2026/01', 'EM_ANDAMENTO') RETURNING id`,
      [municipioParnaibaId, ubsCentroId, usuarioId],
    );

    await expect(
      ds.query(
        `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
         VALUES ($1, $2, $3, 'INV-2026/02', 'EM_ANDAMENTO')`,
        [municipioParnaibaId, ubsCentroId, usuarioId],
      ),
    ).rejects.toThrow(/idx_ciclo_ativo_por_ubs/);

    // Permite EM_ANDAMENTO em outra UBS e múltiplos HOMOLOGADO/CANCELADO na mesma UBS
    await expect(
      ds.query(
        `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
         VALUES ($1, $2, $3, 'INV-2026/01', 'EM_ANDAMENTO')`,
        [municipioOutroId, ubsOutraId, usuarioId],
      ),
    ).resolves.toBeDefined();

    await expect(
      ds.query(
        `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
         VALUES ($1, $2, $3, 'INV-2026/00', 'HOMOLOGADO')`,
        [municipioParnaibaId, ubsCentroId, usuarioId],
      ),
    ).resolves.toBeDefined();

    await ds.query(`DELETE FROM ciclos_inventario WHERE id = $1`, [ciclo1.id]);
  });

  it("calcula divergencia como coluna gerada (quantidade_fisica - quantidade_teorica) e impõe uq_ciclo_lote", async () => {
    const [ciclo] = await ds.query(
      `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
       VALUES ($1, $2, $3, 'INV-2026/03', 'HOMOLOGADO') RETURNING id`,
      [municipioParnaibaId, ubsCentroId, usuarioId],
    );

    const [item] = await ds.query(
      `INSERT INTO inventario_itens (ciclo_id, municipio_id, ubs_id, produto_id, lote_id, quantidade_teorica)
       VALUES ($1, $2, $3, $4, $5, 90) RETURNING id, divergencia`,
      [ciclo.id, municipioParnaibaId, ubsCentroId, produtoId, loteId],
    );
    expect(item.divergencia).toBeNull();

    const [[falta]] = await ds.query(
      `UPDATE inventario_itens SET quantidade_fisica = 30, motivo_divergencia = 'OUTROS', justificativa_divergencia = 'Diferença apurada na prateleira'
       WHERE id = $1 RETURNING divergencia`,
      [item.id],
    );
    expect(falta.divergencia).toBe(-60);

    const [[sobra]] = await ds.query(
      `UPDATE inventario_itens SET quantidade_fisica = 105 WHERE id = $1 RETURNING divergencia`,
      [item.id],
    );
    expect(sobra.divergencia).toBe(15);

    await expect(
      ds.query(
        `INSERT INTO inventario_itens (ciclo_id, municipio_id, ubs_id, produto_id, lote_id, quantidade_teorica)
         VALUES ($1, $2, $3, $4, $5, 90)`,
        [ciclo.id, municipioParnaibaId, ubsCentroId, produtoId, loteId],
      ),
    ).rejects.toThrow(/uq_ciclo_lote/);
  });

  it("aceita AJUSTE_ENTRADA_INVENTARIO e AJUSTE_SAIDA_INVENTARIO em movimentacoes_estoque", async () => {
    for (const tipo of [
      "AJUSTE_ENTRADA_INVENTARIO",
      "AJUSTE_SAIDA_INVENTARIO",
    ]) {
      await expect(
        ds.query(
          `INSERT INTO movimentacoes_estoque
             (municipio_id, ubs_id, lote_id, tipo_movimentacao, quantidade, saldo_anterior, saldo_posterior, usuario_id)
           VALUES ($1, $2, $3, $4, 5, 90, 95, $5)`,
          [municipioParnaibaId, ubsCentroId, loteId, tipo, usuarioId],
        ),
      ).resolves.toBeDefined();
    }
  });

  it("garante RLS por município nas 3 tabelas e imutabilidade (INSERT-only) de atas_inventario para farmaubs_app", async () => {
    const [ciclo] = await ds.query(
      `INSERT INTO ciclos_inventario (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status)
       VALUES ($1, $2, $3, 'INV-2026/04', 'HOMOLOGADO') RETURNING id`,
      [municipioParnaibaId, ubsCentroId, usuarioId],
    );

    const qr = ds.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      await qr.query(`SET LOCAL ROLE farmaubs_app`);
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioParnaibaId,
      ]);

      const [ata] = await qr.query(
        `INSERT INTO atas_inventario
           (ciclo_id, municipio_id, ubs_id, numero_ata, farmaceutico_responsavel_id,
            total_itens_conferidos, total_itens_com_divergencia, total_unidades_sobra, total_unidades_falta,
            hash_integridade, conteudo_declaracao)
         VALUES ($1, $2, $3, 'ATA-INV-2026/001', $4, 1, 0, 0, 0, repeat('a', 64), 'Declaro para os devidos fins.')
         RETURNING id`,
        [ciclo.id, municipioParnaibaId, ubsCentroId, usuarioId],
      );

      const visivel = await qr.query(
        `SELECT id FROM atas_inventario WHERE id = $1`,
        [ata.id],
      );
      expect(visivel).toHaveLength(1);

      // Troca de tenant -> 0 linhas nas 3 tabelas
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioOutroId,
      ]);
      expect(
        await qr.query(`SELECT id FROM ciclos_inventario WHERE id = $1`, [
          ciclo.id,
        ]),
      ).toHaveLength(0);
      expect(
        await qr.query(`SELECT id FROM atas_inventario WHERE id = $1`, [
          ata.id,
        ]),
      ).toHaveLength(0);

      // Volta para o tenant original e valida INSERT-only em atas_inventario
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioParnaibaId,
      ]);
      await qr.query(`SAVEPOINT sp_ata_imutavel`);

      await expect(
        qr.query(
          `UPDATE atas_inventario SET numero_ata = 'FRAUDE' WHERE id = $1`,
          [ata.id],
        ),
      ).rejects.toThrow(/permission denied/i);

      await qr.query(`ROLLBACK TO SAVEPOINT sp_ata_imutavel`);

      await expect(
        qr.query(`DELETE FROM atas_inventario WHERE id = $1`, [ata.id]),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await qr.rollbackTransaction().catch(() => undefined);
      await qr.release();
    }
  });

  it("reverte a migration de inventário sem deixar tabelas ou ENUMs residuais", async () => {
    // Limpa registros com os tipos novos antes de restaurar a CHECK constraint original
    await ds.query(
      `DELETE FROM movimentacoes_estoque WHERE tipo_movimentacao IN ('AJUSTE_ENTRADA_INVENTARIO', 'AJUSTE_SAIDA_INVENTARIO')`,
    );

    // Reverte da mais recente até a de inventário: migrations posteriores (ex.: AL-01)
    // não podem fazer o teste desfazer a migration errada.
    while (await tableExists(ds, "ciclos_inventario")) {
      await ds.undoLastMigration();
    }

    for (const tabela of TABELAS_INVENTARIO) {
      expect(await tableExists(ds, tabela)).toBe(false);
    }

    const enums = await ds.query(
      `SELECT typname FROM pg_type WHERE typname IN ('status_ciclo_inventario', 'motivo_divergencia_inventario')`,
    );
    expect(enums).toHaveLength(0);

    // Reaplica para deixar o banco de teste no estado final esperado
    await ds.runMigrations();
  });
});
