import { DataSource, QueryRunner } from "typeorm";
import type { PayloadEventoAlertaOutbox } from "@farmaubs/shared";
import { TransactionContext } from "../../src/common/transaction/transaction-context.service";
import { AlertasEstoquePgRepository } from "../../src/modules/alertas/infrastructure/adapters/alertas-estoque-pg.repository";
import type { UpsertAlertaParams } from "../../src/modules/alertas/domain/ports/alertas-estoque.repository.port";
import { adminDatabaseUrl, appDatabaseUrl } from "../test-db";

/**
 * AL-03 (#318) - Camada B: integração do AlertasEstoquePgRepository contra PostgreSQL real
 * (farmaubs_app com RLS ativo). Todas as datas derivam da constante HOJE.
 */

const HOJE = "2026-06-15";

const uid = (sufixo: string): string =>
  `8c000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;

const MUN_A = uid("a");
const MUN_B = uid("b");
const UBS_A1 = uid("a1");
const UBS_A2 = uid("a2");
const UBS_B1 = uid("b1");
const FABRICANTE = uid("d1");
const USER_A = uid("e1");
const USER_B = uid("e2");
const PACIENTE_A = uid("f1");
const PACIENTE_B = uid("f2");
const P = (n: number): string => uid(`c${n}`);
const PRODUTOS = [1, 2, 3].map(P);
const EMAIL_SUFIXO = "@alertas-estoque-integ.test";

/**
 * [AL-03]: Soma dias inteiros a uma data civil ISO sem consultar o relógio do sistema.
 * @param dataIso - Data base 'AAAA-MM-DD'.
 * @param dias - Deslocamento em dias (positivo ou negativo).
 * @returns Data resultante no formato 'AAAA-MM-DD'.
 */
function somarDias(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias))
    .toISOString()
    .slice(0, 10);
}

/**
 * [AL-03]: Converte data civil + horário em America/Sao_Paulo (UTC-3) para ISO UTC.
 * @param dataIso - Data civil 'AAAA-MM-DD' derivada de HOJE.
 * @param hora - Hora local em Brasília (0..23).
 * @param minuto - Minuto local em Brasília (0..59).
 * @returns Timestamp UTC equivalente no formato ISO-8601.
 */
function instanteBrtIso(dataIso: string, hora: number, minuto: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return new Date(
    Date.UTC(ano, mes - 1, dia, hora + 3, minuto, 0),
  ).toISOString();
}

describe("AlertasEstoquePgRepository - integração (farmaubs_app, RLS)", () => {
  let admin: DataSource;
  let app: DataSource;
  let transactionContext: TransactionContext;
  let repositorio: AlertasEstoquePgRepository;
  let loteVenceHojeId: string;
  let loteVencidoOntemId: string;
  let loteJanelaConsumoId: string;

  /**
   * [AL-03 / ADR-016]: Executa operação do repositório em transação farmaubs_app com GUC RLS parametrizado.
   * @param municipioId - UUID do município para app.municipio_id, ou null para fail-closed.
   * @param operacao - Callback executado dentro do TransactionContext ativo.
   * @returns Resultado da operação executada sob RLS.
   */
  async function executarNoTenant<T>(
    municipioId: string | null,
    operacao: () => Promise<T>,
  ): Promise<T> {
    const qr: QueryRunner = app.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query(`SELECT set_config('app.municipio_id', $1, true)`, [
        municipioId ?? "",
      ]);
      const resultado = await transactionContext.run(qr, operacao);
      await qr.commitTransaction();
      return resultado;
    } catch (error) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await qr.release();
    }
  }

  /**
   * [AL-03]: Remove apenas alertas e outbox gerados pelos municípios da fixture via conexão admin.
   */
  async function limparEstadoMutavel(): Promise<void> {
    const muns = [MUN_A, MUN_B];
    await admin.query(
      `DELETE FROM outbox_events WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM alertas_estoque WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
  }

  /**
   * [AL-03]: Limpa toda a fixture em ordem reversa de FKs usando apenas DELETE por IDs próprios.
   */
  async function limparTudo(): Promise<void> {
    const muns = [MUN_A, MUN_B];
    const ubss = [UBS_A1, UBS_A2, UBS_B1];
    await limparEstadoMutavel();
    await admin.query(
      `DELETE FROM dispensacao_itens WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM dispensacoes WHERE municipio_id = ANY($1::uuid[])`,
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
    await admin.query(`DELETE FROM users WHERE email LIKE $1`, [
      `%${EMAIL_SUFIXO}`,
    ]);
    await admin.query(`DELETE FROM unidades_saude WHERE id = ANY($1::uuid[])`, [
      ubss,
    ]);
    await admin.query(`DELETE FROM municipios WHERE id = ANY($1::uuid[])`, [
      muns,
    ]);
    await admin.query(`DELETE FROM produtos WHERE id = ANY($1::uuid[])`, [
      PRODUTOS,
    ]);
    await admin.query(`DELETE FROM fabricantes WHERE id = $1`, [FABRICANTE]);
  }

  async function inserirLote(
    municipioId: string,
    ubsId: string,
    produtoId: string,
    numero: string,
    validade: string,
    saldo: number,
  ): Promise<string> {
    const rows: Array<{ id: string }> = await admin.query(
      `INSERT INTO lotes (municipio_id, ubs_id, produto_id, fabricante_id,
         numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ATIVO')
       RETURNING id`,
      [municipioId, ubsId, produtoId, FABRICANTE, numero, validade, saldo],
    );
    return rows[0].id;
  }

  async function inserirDispensacao(
    municipioId: string,
    ubsId: string,
    pacienteId: string,
    dispensadorId: string,
    numero: string,
    criadoEmIso: string,
    status: string,
    loteId: string,
    produtoId: string,
    quantidade: number,
  ): Promise<void> {
    const rows: Array<{ id: string }> = await admin.query(
      `INSERT INTO dispensacoes (municipio_id, unidade_id, paciente_id,
         dispensador_id, numero_atendimento, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        municipioId,
        ubsId,
        pacienteId,
        dispensadorId,
        numero,
        status,
        criadoEmIso,
      ],
    );
    await admin.query(
      `INSERT INTO dispensacao_itens (municipio_id, dispensacao_id,
         medicamento_id, lote_id, quantidade_dispensada)
       VALUES ($1, $2, $3, $4, $5)`,
      [municipioId, rows[0].id, produtoId, loteId, quantidade],
    );
  }

  function montarUpsertVencimento(
    overrides: Partial<UpsertAlertaParams> = {},
  ): UpsertAlertaParams {
    return {
      municipioId: MUN_A,
      ubsId: UBS_A1,
      produtoId: P(1),
      loteId: loteVenceHojeId,
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "ATENCAO",
      titulo: "Lote vence em breve",
      descricao: "Descrição inicial do alerta de lote",
      saldoAtual: 40,
      consumoMedioDiario: null,
      coberturaDias: null,
      diasParaVencer: 35,
      dataValidade: somarDias(HOJE, 35),
      ...overrides,
    };
  }

  function montarPayloadOutbox(
    alertaId: string,
    severidade: "ATENCAO" | "CRITICO",
  ): PayloadEventoAlertaOutbox {
    return {
      alertaId,
      municipioId: MUN_A,
      ubsId: UBS_A1,
      ubsNome: "UBS Alertas Integ A1",
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade,
      produtoNome: "Losartana Integ 50 mg",
      apresentacao: "Comprimido 50 mg",
      numeroLote: "LT-HOJE",
      dataValidade: HOJE,
      diasParaVencer: 0,
      saldoAtual: 40,
      coberturaDias: null,
      pontoPedidoDias: null,
      detectadoEm: `${HOJE}T15:00:00.000Z`,
    };
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    app = new DataSource({ type: "postgres", url: appDatabaseUrl() });
    await admin.initialize();
    await app.initialize();

    await limparTudo();

    const perfis: Array<{ id: string }> = await admin.query(
      `SELECT id FROM perfis LIMIT 1`,
    );
    const perfilId = perfis[0].id;

    await admin.query(
      `INSERT INTO municipios (id, nome, uf, codigo_ibge) VALUES
         ($1, 'Município Alertas Integ A', 'PI', '9900051'),
         ($2, 'Município Alertas Integ B', 'PI', '9900052')`,
      [MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO unidades_saude (id, municipio_id, nome) VALUES
         ($1, $4, 'UBS Alertas Integ A1'),
         ($2, $4, 'UBS Alertas Integ A2'),
         ($3, $5, 'UBS Alertas Integ B1')`,
      [UBS_A1, UBS_A2, UBS_B1, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Fabricante Alertas Integ', 'Fab Integ')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO users (id, nome_completo, email, senha_hash, perfil_id, municipio_id) VALUES
         ($1, 'Usuário Alertas Integ A', $3, 'hash-dummy', $5, $6),
         ($2, 'Usuário Alertas Integ B', $4, 'hash-dummy', $5, $7)`,
      [
        USER_A,
        USER_B,
        `a${EMAIL_SUFIXO}`,
        `b${EMAIL_SUFIXO}`,
        perfilId,
        MUN_A,
        MUN_B,
      ],
    );
    await admin.query(
      `INSERT INTO pacientes (id, municipio_id, cns, cpf, nome_completo, data_nascimento) VALUES
         ($1, $3, '900000000000051', '90000000051', 'Paciente Integ A', '1980-01-01'),
         ($2, $4, '900000000000052', '90000000052', 'Paciente Integ B', '1980-01-01')`,
      [PACIENTE_A, PACIENTE_B, MUN_A, MUN_B],
    );
    await admin.query(
      `INSERT INTO produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo) VALUES
         ($1, 'Losartana Integ 50 mg', 'Losartana potássica', 'Comprimido 50 mg', 'GERAL', true),
         ($2, 'Metformina Integ 850 mg', 'Cloridrato de metformina', 'Comprimido 850 mg', 'GERAL', true),
         ($3, 'Dipirona Integ 500 mg', 'Dipirona sódica', 'Comprimido 500 mg', 'GERAL', true)`,
      [P(1), P(2), P(3)],
    );

    // Lotes para os testes de saldo válido e janela de consumo (todas as datas derivadas de HOJE)
    loteVenceHojeId = await inserirLote(MUN_A, UBS_A1, P(1), "LT-HOJE", HOJE, 40);
    loteVencidoOntemId = await inserirLote(
      MUN_A,
      UBS_A1,
      P(1),
      "LT-VENC-ONTEM",
      somarDias(HOJE, -1),
      100,
    );
    loteJanelaConsumoId = await inserirLote(
      MUN_A,
      UBS_A1,
      P(2),
      "LT-JANELA",
      somarDias(HOJE, 180),
      50,
    );

    // Janela de 30 dias terminando em HOJE: primeiro dia = HOJE - 29, último dia = HOJE.
    const primeiroDiaJanela = somarDias(HOJE, -29);
    const diaAnteriorJanela = somarDias(HOJE, -30);
    const diaSeguinteHoje = somarDias(HOJE, 1);

    // Entram na janela (soma esperada = 1 + 2 + 4 + 8 = 15)
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-IN-FIRST-0000",
      instanteBrtIso(primeiroDiaJanela, 0, 0),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      1,
    );
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-IN-FIRST-2359",
      instanteBrtIso(primeiroDiaJanela, 23, 59),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      2,
    );
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-IN-LAST-0000",
      instanteBrtIso(HOJE, 0, 0),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      4,
    );
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-IN-LAST-2359",
      instanteBrtIso(HOJE, 23, 59),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      8,
    );

    // Ficam fora da janela ou por status
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-OUT-BEFORE-1MIN",
      instanteBrtIso(diaAnteriorJanela, 23, 59),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      100,
    );
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-OUT-AFTER-1MIN",
      instanteBrtIso(diaSeguinteHoje, 0, 1),
      "concluida",
      loteJanelaConsumoId,
      P(2),
      200,
    );
    await inserirDispensacao(
      MUN_A,
      UBS_A1,
      PACIENTE_A,
      USER_A,
      "AL3-OUT-ESTORNADA",
      instanteBrtIso(HOJE, 12, 0),
      "estornada",
      loteJanelaConsumoId,
      P(2),
      400,
    );

    transactionContext = new TransactionContext(app);
    repositorio = new AlertasEstoquePgRepository(transactionContext);
  });

  afterEach(async () => {
    await limparEstadoMutavel();
  });

  afterAll(async () => {
    if (admin?.isInitialized) {
      await limparTudo();
      await admin.destroy();
    }
    if (app?.isInitialized) {
      await app.destroy();
    }
  });

  it("1. upsertAlerta cria na 1ª chamada (criado=true) e atualiza na 2ª (criado=false) com 1 linha no banco", async () => {
    const params = montarUpsertVencimento();

    const primeira = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(params),
    );
    const segunda = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta({ ...params, saldoAtual: 30 }),
    );

    expect(primeira).toEqual({
      alertaId: expect.any(String),
      criado: true,
      severidadeAnterior: null,
    });
    expect(segunda).toEqual({
      alertaId: primeira.alertaId,
      criado: false,
      severidadeAnterior: "ATENCAO",
    });

    const linhas: Array<{ id: string; saldo_atual: number }> = await admin.query(
      `SELECT id, saldo_atual FROM public.alertas_estoque WHERE ubs_id = $1::uuid`,
      [UBS_A1],
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].id).toBe(primeira.alertaId);
    expect(Number(linhas[0].saldo_atual)).toBe(30);
  });

  it("2. upsertAlerta com loteId null (consolidado) não duplica por COALESCE/UUID_ZERO", async () => {
    const params = montarUpsertVencimento({
      produtoId: P(2),
      loteId: null,
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      titulo: "Risco de ruptura — Metformina",
      descricao: "Descrição inicial de ruptura",
      saldoAtual: 50,
      consumoMedioDiario: 3.5,
      coberturaDias: 14,
      diasParaVencer: null,
      dataValidade: null,
    });

    const primeira = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(params),
    );
    const segunda = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta({ ...params, saldoAtual: 45, coberturaDias: 12 }),
    );

    expect(primeira.criado).toBe(true);
    expect(segunda.criado).toBe(false);
    expect(segunda.alertaId).toBe(primeira.alertaId);

    const linhas: Array<{ id: string; lote_id: string | null; saldo_atual: number }> =
      await admin.query(
        `SELECT id, lote_id, saldo_atual
           FROM public.alertas_estoque
          WHERE ubs_id = $1::uuid AND produto_id = $2::uuid`,
        [UBS_A1, P(2)],
      );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].lote_id).toBeNull();
    expect(Number(linhas[0].saldo_atual)).toBe(45);
  });

  it("3. upsertAlerta preserva status LIDO e lido_*, atualiza severidade/descrição e retorna severidadeAnterior", async () => {
    const inicial = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(montarUpsertVencimento()),
    );
    const lidoEm = new Date(`${HOJE}T14:00:00.000Z`);

    const marcado = await executarNoTenant(MUN_A, () =>
      repositorio.marcarLido(inicial.alertaId, UBS_A1, USER_A, lidoEm),
    );
    expect(marcado?.status).toBe("LIDO");

    const atualizado = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(
        montarUpsertVencimento({
          severidade: "CRITICO",
          descricao: "Descrição atualizada após queda para crítico",
          diasParaVencer: 10,
        }),
      ),
    );

    expect(atualizado).toEqual({
      alertaId: inicial.alertaId,
      criado: false,
      severidadeAnterior: "ATENCAO",
    });

    const linhas: Array<{
      status: string;
      severidade: string;
      descricao: string;
      lido_por_id: string;
      lido_em: Date;
    }> = await admin.query(
      `SELECT status, severidade, descricao, lido_por_id, lido_em
         FROM public.alertas_estoque
        WHERE id = $1::uuid`,
      [inicial.alertaId],
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].status).toBe("LIDO");
    expect(linhas[0].severidade).toBe("CRITICO");
    expect(linhas[0].descricao).toBe(
      "Descrição atualizada após queda para crítico",
    );
    expect(linhas[0].lido_por_id).toBe(USER_A);
    expect(linhas[0].lido_em.toISOString()).toBe(lidoEm.toISOString());
  });

  it("4. alerta RESOLVIDO não conflita no índice parcial e novo upsert cria linha nova", async () => {
    const primeiro = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(montarUpsertVencimento()),
    );
    const resolvidos = await executarNoTenant(MUN_A, () =>
      repositorio.resolverAlertas(
        [primeiro.alertaId],
        "Condição normalizada",
        new Date(`${HOJE}T16:00:00.000Z`),
      ),
    );
    expect(resolvidos).toBe(1);

    const segundo = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(montarUpsertVencimento()),
    );

    expect(segundo.criado).toBe(true);
    expect(segundo.alertaId).not.toBe(primeiro.alertaId);
    expect(segundo.severidadeAnterior).toBeNull();

    const linhas: Array<{ id: string; status: string }> = await admin.query(
      `SELECT id, status
         FROM public.alertas_estoque
        WHERE ubs_id = $1::uuid
        ORDER BY created_at ASC, id ASC`,
      [UBS_A1],
    );
    expect(linhas).toHaveLength(2);
    expect(linhas.map((l) => l.status).sort()).toEqual(["ATIVO", "RESOLVIDO"]);
  });

  it("5. CTE consumo inclui apenas concluídas de 00:00 do 1º dia até 23:59 de HOJE em America/Sao_Paulo", async () => {
    const contexto = await executarNoTenant(MUN_A, () =>
      repositorio.carregarContextoAvaliacao(UBS_A1, HOJE, 30),
    );

    const produtoJanela = contexto.produtosHistorico.find(
      (p) => p.produtoId === P(2),
    );
    // 1 (00:00 dia -29) + 2 (23:59 dia -29) + 4 (00:00 HOJE) + 8 (23:59 HOJE) = 15
    expect(produtoJanela?.totalDispensado).toBe(15);
  });

  it("6. saldoValido inclui lote que vence em HOJE e exclui lote vencido ontem", async () => {
    const contexto = await executarNoTenant(MUN_A, () =>
      repositorio.carregarContextoAvaliacao(UBS_A1, HOJE, 30),
    );

    const produtoLotes = contexto.produtosHistorico.find(
      (p) => p.produtoId === P(1),
    );
    expect(produtoLotes?.saldoValido).toBe(40);

    const lotesP1 = contexto.lotesComSaldo.filter((l) => l.produtoId === P(1));
    expect(lotesP1.map((l) => l.loteId).sort()).toEqual(
      [loteVenceHojeId, loteVencidoOntemId].sort(),
    );
  });

  it("7. outbox evita duplicidade por idempotency_key e descarta 2º evento com severidade diferente no mesmo dia", async () => {
    const alerta = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(montarUpsertVencimento()),
    );
    const idempotencyKey = `alerta:${UBS_A1}:VENCIMENTO_PROXIMO:${P(1)}:${loteVenceHojeId}:${HOJE}`;

    await executarNoTenant(MUN_A, () =>
      repositorio.registrarEventoOutbox({
        municipioId: MUN_A,
        ubsId: UBS_A1,
        aggregateId: alerta.alertaId,
        eventType: "ALERTA_ATENCAO_DETECTADO",
        idempotencyKey,
        payload: montarPayloadOutbox(alerta.alertaId, "ATENCAO"),
      }),
    );

    // Chamada idêntica repetida
    await executarNoTenant(MUN_A, () =>
      repositorio.registrarEventoOutbox({
        municipioId: MUN_A,
        ubsId: UBS_A1,
        aggregateId: alerta.alertaId,
        eventType: "ALERTA_ATENCAO_DETECTADO",
        idempotencyKey,
        payload: montarPayloadOutbox(alerta.alertaId, "ATENCAO"),
      }),
    );

    // Subida ATENCAO -> CRITICO no mesmo dia usa a mesma idempotency_key (ON CONFLICT DO NOTHING)
    await executarNoTenant(MUN_A, () =>
      repositorio.registrarEventoOutbox({
        municipioId: MUN_A,
        ubsId: UBS_A1,
        aggregateId: alerta.alertaId,
        eventType: "ALERTA_CRITICO_DETECTADO",
        idempotencyKey,
        payload: montarPayloadOutbox(alerta.alertaId, "CRITICO"),
      }),
    );

    const eventos: Array<{
      event_type: string;
      idempotency_key: string;
      payload: PayloadEventoAlertaOutbox;
    }> = await admin.query(
      `SELECT event_type, idempotency_key, payload
         FROM public.outbox_events
        WHERE municipio_id = $1::uuid`,
      [MUN_A],
    );
    expect(eventos).toHaveLength(1);
    expect(eventos[0].idempotency_key).toBe(idempotencyKey);
    expect(eventos[0].event_type).toBe("ALERTA_ATENCAO_DETECTADO");
    expect(eventos[0].payload.severidade).toBe("ATENCAO");
  });

  it("8. isolamento: marcarLido de outra UBS não altera linha e RLS por app.municipio_id isola municípios", async () => {
    const criado = await executarNoTenant(MUN_A, () =>
      repositorio.upsertAlerta(montarUpsertVencimento()),
    );

    const tentativaOutraUbs = await executarNoTenant(MUN_A, () =>
      repositorio.marcarLido(
        criado.alertaId,
        UBS_A2,
        USER_A,
        new Date(`${HOJE}T15:00:00.000Z`),
      ),
    );
    expect(tentativaOutraUbs).toBeNull();

    const linhaNoBanco: Array<{ status: string; lido_por_id: string | null }> =
      await admin.query(
        `SELECT status, lido_por_id FROM public.alertas_estoque WHERE id = $1::uuid`,
        [criado.alertaId],
      );
    expect(linhaNoBanco[0]).toEqual({ status: "ATIVO", lido_por_id: null });

    const resumoComoMunB = await executarNoTenant(MUN_B, () =>
      repositorio.obterResumo(UBS_A1),
    );
    expect(resumoComoMunB.totalAtivos).toBe(0);

    const listaComoMunB = await executarNoTenant(MUN_B, () =>
      repositorio.listarPaginado(UBS_A1, {
        aba: "TODOS",
        apenasNaoLidos: false,
        pagina: 1,
        limite: 20,
      }),
    );
    expect(listaComoMunB.total).toBe(0);
    expect(listaComoMunB.itens).toEqual([]);

    const resumoFailClosed = await executarNoTenant(null, () =>
      repositorio.obterResumo(UBS_A1),
    );
    expect(resumoFailClosed.totalAtivos).toBe(0);

    const resumoComoMunA = await executarNoTenant(MUN_A, () =>
      repositorio.obterResumo(UBS_A1),
    );
    expect(resumoComoMunA.totalAtivos).toBe(1);
  });
});
