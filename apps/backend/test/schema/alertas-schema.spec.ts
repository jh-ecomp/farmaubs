import { DataSource } from "typeorm";
import {
  createTestDataSource,
  getColumns,
  resetTestDatabase,
  tableExists,
} from "./schema-harness";

const TABELAS_ALERTAS = [
  "parametros_operacionais_ubs",
  "alertas_estoque",
  "outbox_events",
] as const;

const UUID_INEXISTENTE = "00000000-0000-0000-0000-0000000000aa";

interface ParametroRow {
  ubs_id: string;
  municipio_id: string;
  limiar_vencimento_dias: number;
  estoque_seguranca_dias: number;
  janela_consumo_dias: number;
  caf_lead_time_days: number;
}

interface CampoAlerta {
  municipioId?: string;
  ubsId?: string;
  produtoId?: string;
  loteId?: string | null;
  tipo?: string;
  severidade?: string;
  status?: string;
  resolvidoEm?: string | null;
}

describe("AL-01 — Integridade do Schema de Alertas, Parâmetros Operacionais e Outbox (Camada B)", () => {
  let ds: DataSource;
  let municipioParnaibaId: string;
  let municipioOutroId: string;
  let ubsCentroId: string;
  let ubsNorteId: string;
  let ubsOutraId: string;
  let usuarioId: string;
  let produtoId: string;
  let produto2Id: string;
  let loteId: string;

  /**
   * [AL-01 / RF022 / RF023]: Insere um alerta de estoque com valores padrão válidos.
   * @param campos - Sobrescritas dos campos do alerta (município, UBS, produto, lote, tipo, severidade, status).
   * @returns Identificador do alerta criado.
   * @throws {QueryFailedError} Quando o banco rejeitar o registro (CHECK, FK, índice único ou RLS).
   */
  async function inserirAlerta(campos: CampoAlerta = {}): Promise<string> {
    const [row]: { id: string }[] = await ds.query(
      `INSERT INTO alertas_estoque
         (municipio_id, ubs_id, produto_id, lote_id, tipo_alerta, severidade, status,
          titulo, descricao, saldo_atual, resolvido_em)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Titulo do alerta', 'Descricao do alerta', 10, $8)
       RETURNING id`,
      [
        campos.municipioId ?? municipioParnaibaId,
        campos.ubsId ?? ubsCentroId,
        campos.produtoId ?? produtoId,
        campos.loteId === undefined ? loteId : campos.loteId,
        campos.tipo ?? "VENCIMENTO_PROXIMO",
        campos.severidade ?? "CRITICO",
        campos.status ?? "ATIVO",
        campos.resolvidoEm ?? null,
      ],
    );
    return row.id;
  }

  /**
   * [AL-01 / ADR-004]: Insere um evento na fila outbox com valores padrão válidos.
   * @param chave - Valor de idempotency_key do evento.
   * @param extras - Sobrescritas de status, canal, tentativas e município.
   * @returns Identificador do evento criado.
   * @throws {QueryFailedError} Quando o banco rejeitar o evento (CHECK, FK ou chave duplicada).
   */
  async function inserirOutbox(
    chave: string,
    extras: {
      municipioId?: string;
      status?: string;
      canal?: string;
      tentativas?: number;
    } = {},
  ): Promise<string> {
    const [row]: { id: string }[] = await ds.query(
      `INSERT INTO outbox_events
         (municipio_id, ubs_id, aggregate_type, aggregate_id, event_type, idempotency_key,
          payload, status, canal, tentativas)
       VALUES ($1, $2, 'ALERTA_ESTOQUE', gen_random_uuid(), 'ALERTA_ESTOQUE_CRIADO', $3,
               $4::jsonb, COALESCE($5, 'PENDENTE'), COALESCE($6, 'EMAIL'), COALESCE($7, 0))
       RETURNING id`,
      [
        extras.municipioId ?? municipioParnaibaId,
        ubsCentroId,
        chave,
        JSON.stringify({ lote: "LT-AL01" }),
        extras.status ?? null,
        extras.canal ?? null,
        extras.tentativas ?? null,
      ],
    );
    return row.id;
  }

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
    // caf_lead_time_days fora da faixa 1..60 para exercitar o clamp do backfill
    const [ubsNorte] = await ds.query(
      `INSERT INTO unidades_saude (municipio_id, nome, endereco, responsavel_tecnico, caf_lead_time_days)
       VALUES ($1, 'UBS Norte', 'Av. Norte, 20', 'Dr. Paulo', 90) RETURNING id`,
      [municipioParnaibaId],
    );
    const [ubsOutra] = await ds.query(
      `INSERT INTO unidades_saude (municipio_id, nome, endereco, responsavel_tecnico, caf_lead_time_days)
       VALUES ($1, 'UBS Teresina Norte', 'Av. Central, 50', 'Dr. Marcos', 10) RETURNING id`,
      [municipioOutroId],
    );
    ubsCentroId = ubsCentro.id;
    ubsNorteId = ubsNorte.id;
    ubsOutraId = ubsOutra.id;

    const [perfil] = await ds.query(
      `INSERT INTO perfis (codigo, nome) VALUES ('FARMACEUTICO_RESPONSAVEL', 'Farmacêutico Responsável')
       ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome RETURNING id`,
    );
    const [user] = await ds.query(
      `INSERT INTO users (municipio_id, nome_completo, email, senha_hash, perfil_id, ativo, deve_trocar_senha, tentativas_login_falhas)
       VALUES ($1, 'Farmacêutico AL01', 'farma.al01@farmaubs.test', 'hash', $2, true, false, 0) RETURNING id`,
      [municipioParnaibaId, perfil.id],
    );
    usuarioId = user.id;

    const [prod] = await ds.query(
      `INSERT INTO produtos (nome_comercial, principio_ativo, dosagem, apresentacao, categoria)
       VALUES ('Atenolol', 'Atenolol', '50mg', 'Comprimido', 'GERAL') RETURNING id`,
    );
    const [prod2] = await ds.query(
      `INSERT INTO produtos (nome_comercial, principio_ativo, dosagem, apresentacao, categoria)
       VALUES ('Losartana', 'Losartana', '50mg', 'Comprimido', 'GERAL') RETURNING id`,
    );
    produtoId = prod.id;
    produto2Id = prod2.id;

    const [fab] = await ds.query(
      `INSERT INTO fabricantes (razao_social, nome_fantasia, cnpj)
       VALUES ('EMS S/A', 'EMS', '57507378000365') RETURNING id`,
    );
    const [lote] = await ds.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id, numero_lote, data_validade, saldo_atual)
       VALUES ($1, $2, $3, $4, 'LT-AL01', '2028-12-31', 90) RETURNING id`,
      [municipioParnaibaId, ubsCentroId, produtoId, fab.id],
    );
    loteId = lote.id;
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it("cria as 3 tabelas com defaults canônicos e RLS ativado e forçado", async () => {
    for (const tabela of TABELAS_ALERTAS) {
      expect(await tableExists(ds, tabela)).toBe(true);
    }

    const colunas = await getColumns(ds, "parametros_operacionais_ubs");
    const defaults = Object.fromEntries(
      colunas.map((c) => [c.column_name, c.column_default]),
    );
    expect(defaults.limiar_vencimento_dias).toBe("90");
    expect(defaults.estoque_seguranca_dias).toBe("7");
    expect(defaults.caf_lead_time_days).toBe("15");
    expect(defaults.janela_consumo_dias).toBe("90");
    expect(defaults.notificar_email_vencimento).toBe("true");
    expect(defaults.notificar_email_ruptura).toBe("true");

    const rls: {
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }[] = await ds.query(
      `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relnamespace = 'public'::regnamespace AND relname = ANY($1)`,
      [Array.from(TABELAS_ALERTAS)],
    );
    expect(rls).toHaveLength(3);
    for (const linha of rls) {
      expect(linha.relrowsecurity).toBe(true);
      expect(linha.relforcerowsecurity).toBe(true);
    }
  });

  it("executa down sem resíduos e up com backfill de parâmetros padrão para as UBSs existentes", async () => {
    // As UBSs já existem; reverte a AL-01 (e qualquer migration posterior) e reaplica
    while (await tableExists(ds, "parametros_operacionais_ubs")) {
      await ds.undoLastMigration();
    }
    for (const tabela of TABELAS_ALERTAS) {
      expect(await tableExists(ds, tabela)).toBe(false);
    }

    await ds.runMigrations();

    const rows: ParametroRow[] = await ds.query(
      `SELECT ubs_id, municipio_id, limiar_vencimento_dias, estoque_seguranca_dias,
              janela_consumo_dias, caf_lead_time_days
       FROM parametros_operacionais_ubs`,
    );
    expect(rows).toHaveLength(3);

    const porUbs = new Map(rows.map((r) => [r.ubs_id, r]));
    const centro = porUbs.get(ubsCentroId);
    expect(centro).toMatchObject({
      municipio_id: municipioParnaibaId,
      limiar_vencimento_dias: 90,
      estoque_seguranca_dias: 7,
      janela_consumo_dias: 90,
      caf_lead_time_days: 10,
    });
    // 90 está fora de 1..60: o backfill limita ao teto
    expect(porUbs.get(ubsNorteId)?.caf_lead_time_days).toBe(60);
    expect(porUbs.get(ubsOutraId)?.municipio_id).toBe(municipioOutroId);
  });

  it("valida os CHECKs de limites de parametros_operacionais_ubs e a relação 1:1 com a UBS", async () => {
    const invalidos: [string, number, string][] = [
      ["limiar_vencimento_dias", 14, "chk_limiar_vencimento_dias"],
      ["limiar_vencimento_dias", 366, "chk_limiar_vencimento_dias"],
      ["estoque_seguranca_dias", -1, "chk_estoque_seguranca_dias"],
      ["estoque_seguranca_dias", 91, "chk_estoque_seguranca_dias"],
      ["caf_lead_time_days", 0, "chk_caf_lead_time_days"],
      ["caf_lead_time_days", 61, "chk_caf_lead_time_days"],
      ["janela_consumo_dias", 45, "chk_janela_consumo_dias"],
    ];
    for (const [coluna, valor, constraint] of invalidos) {
      await expect(
        ds.query(
          `UPDATE parametros_operacionais_ubs SET ${coluna} = $1 WHERE ubs_id = $2`,
          [valor, ubsCentroId],
        ),
      ).rejects.toThrow(new RegExp(constraint));
    }

    // Limites inclusivos são aceitos
    await expect(
      ds.query(
        `UPDATE parametros_operacionais_ubs
         SET limiar_vencimento_dias = 15, estoque_seguranca_dias = 0, caf_lead_time_days = 1, janela_consumo_dias = 30
         WHERE ubs_id = $1`,
        [ubsCentroId],
      ),
    ).resolves.toBeDefined();
    await expect(
      ds.query(
        `UPDATE parametros_operacionais_ubs
         SET limiar_vencimento_dias = 365, estoque_seguranca_dias = 90, caf_lead_time_days = 60, janela_consumo_dias = 365
         WHERE ubs_id = $1`,
        [ubsCentroId],
      ),
    ).resolves.toBeDefined();
    await ds.query(
      `UPDATE parametros_operacionais_ubs
       SET limiar_vencimento_dias = 90, estoque_seguranca_dias = 7, caf_lead_time_days = 10, janela_consumo_dias = 90
       WHERE ubs_id = $1`,
      [ubsCentroId],
    );

    await expect(
      ds.query(
        `INSERT INTO parametros_operacionais_ubs (municipio_id, ubs_id) VALUES ($1, $2)`,
        [municipioParnaibaId, ubsCentroId],
      ),
    ).rejects.toThrow(/uq_parametros_operacionais_ubs_ubs/);
  });

  it("valida os CHECKs de tipo, severidade, status, lote por tipo e coerência de resolução em alertas_estoque", async () => {
    await expect(inserirAlerta({ tipo: "OUTRO" })).rejects.toThrow(
      /chk_alertas_tipo_alerta/,
    );
    await expect(inserirAlerta({ severidade: "BAIXA" })).rejects.toThrow(
      /chk_alertas_severidade/,
    );
    await expect(inserirAlerta({ status: "ARQUIVADO" })).rejects.toThrow(
      /chk_alertas_status/,
    );

    // Alertas de vencimento exigem lote; ruptura consolidada não
    await expect(
      inserirAlerta({ tipo: "VENCIDO", loteId: null }),
    ).rejects.toThrow(/chk_alerta_lote_por_tipo/);
    await expect(
      inserirAlerta({ tipo: "VENCIMENTO_PROXIMO", loteId: null }),
    ).rejects.toThrow(/chk_alerta_lote_por_tipo/);

    // RESOLVIDO <=> resolvido_em preenchido
    await expect(inserirAlerta({ status: "RESOLVIDO" })).rejects.toThrow(
      /chk_alerta_resolucao/,
    );
    await expect(
      inserirAlerta({ status: "ATIVO", resolvidoEm: new Date().toISOString() }),
    ).rejects.toThrow(/chk_alerta_resolucao/);

    await expect(
      inserirAlerta({
        tipo: "RISCO_RUPTURA",
        loteId: null,
        status: "RESOLVIDO",
        resolvidoEm: new Date().toISOString(),
      }),
    ).resolves.toEqual(expect.any(String));
  });

  it("bloqueia alerta aberto duplicado via idx_alerta_unico_nao_resolvido e permite após RESOLVIDO", async () => {
    const primeiro = await inserirAlerta();

    await expect(inserirAlerta()).rejects.toThrow(
      /idx_alerta_unico_nao_resolvido/,
    );
    // LIDO também é considerado aberto
    await expect(inserirAlerta({ status: "LIDO" })).rejects.toThrow(
      /idx_alerta_unico_nao_resolvido/,
    );
    // Tipo diferente para o mesmo lote é outro alerta
    await expect(inserirAlerta({ tipo: "VENCIDO" })).resolves.toEqual(
      expect.any(String),
    );

    await ds.query(
      `UPDATE alertas_estoque SET status = 'RESOLVIDO', resolvido_em = now() WHERE id = $1`,
      [primeiro],
    );
    await expect(inserirAlerta()).resolves.toEqual(expect.any(String));

    // lote_id NULL é tratado como valor único pelo COALESCE
    const ruptura = { tipo: "RISCO_RUPTURA", loteId: null } as const;
    await inserirAlerta(ruptura);
    await expect(inserirAlerta(ruptura)).rejects.toThrow(
      /idx_alerta_unico_nao_resolvido/,
    );
    await expect(
      inserirAlerta({
        ...ruptura,
        municipioId: municipioOutroId,
        ubsId: ubsOutraId,
      }),
    ).resolves.toEqual(expect.any(String));
  });

  it("garante idempotency_key única, CHECKs do outbox e defaults de processamento", async () => {
    const id = await inserirOutbox("al01-chave-1");

    const [padrao]: {
      status: string;
      canal: string;
      tentativas: number;
      tem_proxima: boolean;
    }[] = await ds.query(
      `SELECT status, canal, tentativas, proxima_tentativa_em IS NOT NULL AS tem_proxima
       FROM outbox_events WHERE id = $1`,
      [id],
    );
    expect(padrao).toEqual({
      status: "PENDENTE",
      canal: "EMAIL",
      tentativas: 0,
      tem_proxima: true,
    });

    await expect(inserirOutbox("al01-chave-1")).rejects.toThrow(
      /uq_outbox_idempotency_key/,
    );
    await expect(
      inserirOutbox("al01-chave-2", { status: "CANCELADO" }),
    ).rejects.toThrow(/chk_outbox_status/);
    await expect(
      inserirOutbox("al01-chave-3", { canal: "SMS" }),
    ).rejects.toThrow(/chk_outbox_canal/);
    await expect(
      inserirOutbox("al01-chave-4", { tentativas: -1 }),
    ).rejects.toThrow(/chk_outbox_tentativas/);

    for (const status of ["PROCESSANDO", "PROCESSADO", "FALHA"]) {
      await expect(
        inserirOutbox(`al01-status-${status}`, { status }),
      ).resolves.toEqual(expect.any(String));
    }
  });

  it("rejeita referências inexistentes e impede exclusão de UBS referenciada (FKs RESTRICT)", async () => {
    await expect(
      inserirAlerta({ produtoId: UUID_INEXISTENTE }),
    ).rejects.toThrow(/foreign key constraint/);
    await expect(inserirAlerta({ ubsId: UUID_INEXISTENTE })).rejects.toThrow(
      /foreign key constraint/,
    );
    await expect(inserirAlerta({ loteId: UUID_INEXISTENTE })).rejects.toThrow(
      /foreign key constraint/,
    );
    await expect(
      ds.query(
        `INSERT INTO parametros_operacionais_ubs (municipio_id, ubs_id) VALUES ($1, $2)`,
        [municipioParnaibaId, UUID_INEXISTENTE],
      ),
    ).rejects.toThrow(/foreign key constraint/);
    await expect(
      inserirOutbox("al01-fk-municipio", { municipioId: UUID_INEXISTENTE }),
    ).rejects.toThrow(/foreign key constraint/);

    // Sem CASCADE: a UBS possui parâmetros e alertas, então a exclusão é barrada
    await expect(
      ds.query(`DELETE FROM unidades_saude WHERE id = $1`, [ubsCentroId]),
    ).rejects.toThrow(/foreign key constraint/);

    // usuarioId segue válido como referência de auditoria
    await expect(
      ds.query(
        `UPDATE parametros_operacionais_ubs SET atualizado_por_id = $1 WHERE ubs_id = $2`,
        [usuarioId, ubsCentroId],
      ),
    ).resolves.toBeDefined();
    await expect(
      ds.query(
        `UPDATE parametros_operacionais_ubs SET atualizado_por_id = $1 WHERE ubs_id = $2`,
        [UUID_INEXISTENTE, ubsCentroId],
      ),
    ).rejects.toThrow(/foreign key constraint/);
  });

  it("isola por município, filtra por UBS quando app.current_ubs_id está definido e nega DELETE a farmaubs_app", async () => {
    const qr = ds.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      await qr.query(`SET LOCAL ROLE farmaubs_app`);
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioParnaibaId,
      ]);

      for (const ubsId of [ubsCentroId, ubsNorteId]) {
        await qr.query(
          `INSERT INTO alertas_estoque
             (municipio_id, ubs_id, produto_id, tipo_alerta, severidade, titulo, descricao, saldo_atual)
           VALUES ($1, $2, $3, 'RISCO_RUPTURA', 'ATENCAO', 'Ruptura', 'Cobertura baixa', 5)`,
          [municipioParnaibaId, ubsId, produto2Id],
        );
      }

      // Só município no contexto: enxerga as duas UBSs do município
      const nivelMunicipio: { ubs_id: string }[] = await qr.query(
        `SELECT ubs_id FROM alertas_estoque WHERE produto_id = $1`,
        [produto2Id],
      );
      expect(nivelMunicipio).toHaveLength(2);

      // Com a UBS no contexto: o banco restringe a ela
      await qr.query(`SELECT set_config('app.current_ubs_id', $1, true)`, [
        ubsCentroId,
      ]);
      const nivelUbs: { ubs_id: string }[] = await qr.query(
        `SELECT ubs_id FROM alertas_estoque WHERE produto_id = $1`,
        [produto2Id],
      );
      expect(nivelUbs).toEqual([{ ubs_id: ubsCentroId }]);
      const parametros: { ubs_id: string }[] = await qr.query(
        `SELECT ubs_id FROM parametros_operacionais_ubs`,
      );
      expect(parametros).toEqual([{ ubs_id: ubsCentroId }]);

      // WITH CHECK impede gravar para outra UBS enquanto o contexto está fixado
      await qr.query(`SAVEPOINT sp_ubs_cruzada`);
      await expect(
        qr.query(
          `INSERT INTO outbox_events
             (municipio_id, ubs_id, aggregate_type, aggregate_id, event_type, idempotency_key, payload)
           VALUES ($1, $2, 'ALERTA_ESTOQUE', gen_random_uuid(), 'ALERTA_ESTOQUE_CRIADO', 'al01-rls-ubs-cruzada', '{}'::jsonb)`,
          [municipioParnaibaId, ubsNorteId],
        ),
      ).rejects.toThrow(/row-level security/i);
      await qr.query(`ROLLBACK TO SAVEPOINT sp_ubs_cruzada`);

      // Outro município: nada do município de Parnaíba é visível
      await qr.query(`SELECT set_config('app.current_ubs_id', '', true)`);
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioOutroId,
      ]);
      expect(
        await qr.query(`SELECT id FROM alertas_estoque WHERE produto_id = $1`, [
          produto2Id,
        ]),
      ).toHaveLength(0);
      expect(
        await qr.query(
          `SELECT id FROM parametros_operacionais_ubs WHERE ubs_id = $1`,
          [ubsCentroId],
        ),
      ).toHaveLength(0);

      // Sem município no contexto: falha fechada nas 3 tabelas
      await qr.query(`SELECT set_config('app.municipio_id', '', true)`);
      for (const tabela of TABELAS_ALERTAS) {
        expect(await qr.query(`SELECT id FROM ${tabela}`)).toHaveLength(0);
      }

      // farmaubs_app não tem DELETE em nenhuma das tabelas (soft delete / histórico preservado)
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioParnaibaId,
      ]);
      for (const tabela of TABELAS_ALERTAS) {
        await qr.query(`SAVEPOINT sp_delete`);
        await expect(qr.query(`DELETE FROM ${tabela}`)).rejects.toThrow(
          /permission denied/i,
        );
        await qr.query(`ROLLBACK TO SAVEPOINT sp_delete`);
      }
    } finally {
      await qr.rollbackTransaction().catch(() => undefined);
      await qr.release();
    }
  });

  it("cria índice de lease expirado e funções SECURITY DEFINER do outbox com privilégios restritos a farmaubs_app", async () => {
    const indices: Array<{ indexname: string }> = await ds.query(
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = 'public'
         AND tablename = 'outbox_events'
         AND indexname = 'idx_outbox_processando_expirados'`,
    );
    expect(indices).toHaveLength(1);

    const nomesFuncoes = [
      "outbox_reservar_eventos_pendentes",
      "outbox_concluir_evento",
      "outbox_agendar_retentativa",
      "outbox_ler_preferencias_email_ubs",
      "outbox_buscar_destinatarios_alerta",
    ];
    const funcoes: Array<{
      proname: string;
      prosecdef: boolean;
      proconfig: string[] | null;
      pub_exec: boolean;
      app_exec: boolean;
    }> = await ds.query(
      `SELECT p.proname,
              p.prosecdef,
              p.proconfig,
              has_function_privilege('public', p.oid, 'EXECUTE') AS pub_exec,
              has_function_privilege('farmaubs_app', p.oid, 'EXECUTE') AS app_exec
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = ANY($1::text[])
       ORDER BY p.proname`,
      [nomesFuncoes],
    );

    expect(funcoes).toHaveLength(5);
    for (const fn of funcoes) {
      expect(fn.prosecdef).toBe(true);
      expect(fn.proconfig).toEqual(
        expect.arrayContaining(["search_path=public, pg_temp"]),
      );
      expect(fn.pub_exec).toBe(false);
      expect(fn.app_exec).toBe(true);
    }

    // Reverte até a migration AL-04 e confirma remoção sem resíduos, depois reaplica
    let reverted = false;
    while (!reverted) {
      const [ultima]: Array<{ name: string }> = await ds.query(
        `SELECT name FROM migrations ORDER BY id DESC LIMIT 1`,
      );
      if (!ultima) break;
      await ds.undoLastMigration();
      if (ultima.name === "CreateOutboxWorkerFunctions1793300000000") {
        reverted = true;
      }
    }
    const aposUndo: Array<{ proname: string }> = await ds.query(
      `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = ANY($1::text[])`,
      [nomesFuncoes],
    );
    expect(aposUndo).toHaveLength(0);

    await ds.runMigrations();
  });
});
