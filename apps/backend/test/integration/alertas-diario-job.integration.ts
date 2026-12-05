import { ConfigService } from "@nestjs/config";
import { DataSource } from "typeorm";
import { TransactionContext } from "../../src/common/transaction/transaction-context.service";
import { AvaliarAlertasUbsUseCase } from "../../src/modules/alertas/application/use-cases/avaliar-alertas-ubs.use-case";
import type { AlertasDiarioLoggerPort } from "../../src/modules/alertas/domain/ports/alertas-diario-logger.port";
import { AlertasEstoquePgRepository } from "../../src/modules/alertas/infrastructure/adapters/alertas-estoque-pg.repository";
import { ParametrosOperacionaisPgRepository } from "../../src/modules/alertas/infrastructure/adapters/parametros-operacionais-pg.repository";
import { AlertasDiarioJob } from "../../src/modules/alertas/infrastructure/jobs/alertas-diario.job";
import { adminDatabaseUrl, appDatabaseUrl } from "../test-db";

/**
 * Camada B: integração do AlertasDiarioJob contra PostgreSQL real
 * (listagem e execução via farmaubs_app com RLS ativo; leitura de verificação via farmaubs_admin).
 */

const HOJE = "2026-06-15";
const AGORA_BRT = new Date(`${HOJE}T03:05:00.000Z`);

const uid = (sufixo: string): string =>
  `8d000000-0000-4000-8000-${sufixo.padStart(12, "0")}`;

const MUN_A = uid("a");
const MUN_B = uid("b");
const MUN_INATIVO = uid("c");
const UBS_A1 = uid("a1");
const UBS_B1 = uid("b1");
const UBS_INATIVA = uid("c1");
const FABRICANTE = uid("d1");
const P = (n: number): string => uid(`e${n}`);
const PRODUTOS = [1, 2, 3].map(P);

/**
 * Soma dias inteiros a uma data civil ISO sem consultar o relógio do sistema.
 * @param dataIso - Data base 'AAAA-MM-DD'.
 * @param dias - Deslocamento em dias.
 * @returns Data resultante no formato 'AAAA-MM-DD'.
 */
function somarDias(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias))
    .toISOString()
    .slice(0, 10);
}

describe("AlertasDiarioJob - integração (farmaubs_app, RLS)", () => {
  let admin: DataSource;
  let app: DataSource;
  let transactionContext: TransactionContext;
  let avaliarUseCase: AvaliarAlertasUbsUseCase;
  let loggerMock: { log: jest.Mock; error: jest.Mock };
  let job: AlertasDiarioJob;

  async function limparEstadoMutavel(): Promise<void> {
    const muns = [MUN_A, MUN_B, MUN_INATIVO];
    await admin.query(
      `DELETE FROM public.outbox_events WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM public.alertas_estoque WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
  }

  async function limparTudo(): Promise<void> {
    const muns = [MUN_A, MUN_B, MUN_INATIVO];
    const ubss = [UBS_A1, UBS_B1, UBS_INATIVA];
    await limparEstadoMutavel();
    await admin.query(
      `DELETE FROM public.lotes WHERE municipio_id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM public.unidades_saude WHERE id = ANY($1::uuid[])`,
      [ubss],
    );
    await admin.query(
      `DELETE FROM public.municipios WHERE id = ANY($1::uuid[])`,
      [muns],
    );
    await admin.query(
      `DELETE FROM public.produtos WHERE id = ANY($1::uuid[])`,
      [PRODUTOS],
    );
    await admin.query(`DELETE FROM public.fabricantes WHERE id = $1`, [
      FABRICANTE,
    ]);
  }

  async function inserirLote(
    municipioId: string,
    ubsId: string,
    produtoId: string,
    numero: string,
    validade: string,
    saldo: number,
  ): Promise<void> {
    await admin.query(
      `INSERT INTO public.lotes (municipio_id, ubs_id, produto_id, fabricante_id,
         numero_lote, data_validade, saldo_atual, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ATIVO')`,
      [municipioId, ubsId, produtoId, FABRICANTE, numero, validade, saldo],
    );
  }

  beforeAll(async () => {
    admin = new DataSource({ type: "postgres", url: adminDatabaseUrl() });
    app = new DataSource({ type: "postgres", url: appDatabaseUrl() });
    await admin.initialize();
    await app.initialize();

    await limparTudo();

    await admin.query(
      `INSERT INTO public.municipios (id, nome, uf, codigo_ibge, ativo) VALUES
         ($1, 'Município Job Alertas A', 'PI', '9900061', true),
         ($2, 'Município Job Alertas B', 'PI', '9900062', true),
         ($3, 'Município Job Alertas Inativo', 'PI', '9900063', false)`,
      [MUN_A, MUN_B, MUN_INATIVO],
    );
    await admin.query(
      `INSERT INTO public.unidades_saude (id, municipio_id, nome) VALUES
         ($1, $4, 'UBS Job A1'),
         ($2, $5, 'UBS Job B1'),
         ($3, $6, 'UBS Job Inativa')`,
      [UBS_A1, UBS_B1, UBS_INATIVA, MUN_A, MUN_B, MUN_INATIVO],
    );
    await admin.query(
      `INSERT INTO public.fabricantes (id, razao_social, nome_fantasia)
       VALUES ($1, 'Fabricante Job Alertas', 'Fab Job')`,
      [FABRICANTE],
    );
    await admin.query(
      `INSERT INTO public.produtos (id, nome_comercial, principio_ativo, apresentacao, categoria, ativo) VALUES
         ($1, 'Losartana Job 50 mg', 'Losartana potássica', 'Comprimido 50 mg', 'GERAL', true),
         ($2, 'Metformina Job 850 mg', 'Cloridrato de metformina', 'Comprimido 850 mg', 'GERAL', true),
         ($3, 'Dipirona Job 500 mg', 'Dipirona sódica', 'Comprimido 500 mg', 'GERAL', true)`,
      [P(1), P(2), P(3)],
    );

    const validadeProxima = somarDias(HOJE, 10);
    await inserirLote(MUN_A, UBS_A1, P(1), "LT-JOB-A1", validadeProxima, 20);
    await inserirLote(MUN_B, UBS_B1, P(2), "LT-JOB-B1", validadeProxima, 30);
    await inserirLote(
      MUN_INATIVO,
      UBS_INATIVA,
      P(3),
      "LT-JOB-INAT",
      validadeProxima,
      15,
    );

    transactionContext = new TransactionContext(app);
    const parametrosRepo = new ParametrosOperacionaisPgRepository(
      transactionContext,
    );
    const alertasRepo = new AlertasEstoquePgRepository(transactionContext);
    avaliarUseCase = new AvaliarAlertasUbsUseCase(parametrosRepo, alertasRepo);
  });

  beforeEach(async () => {
    await limparEstadoMutavel();
    loggerMock = {
      log: jest.fn(),
      error: jest.fn(),
    };
    job = new AlertasDiarioJob(
      app,
      new ConfigService({ NODE_ENV: "test" }),
      transactionContext,
      avaliarUseCase,
      loggerMock as AlertasDiarioLoggerPort,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await limparTudo();
    await app?.destroy();
    await admin?.destroy();
  });

  it("lista apenas UBSs de municípios ativos como farmaubs_app, não vaza app.is_admin e grava alertas no município correto", async () => {
    const originalExecute = avaliarUseCase.execute.bind(avaliarUseCase);
    const gucsPorUbs = new Map<
      string,
      { isAdmin: string | null; municipioId: string | null }
    >();

    jest
      .spyOn(avaliarUseCase, "execute")
      .mockImplementation(async (ubsId, dataRef) => {
        const rows = (await transactionContext.getManager().query(
          `SELECT current_setting('app.is_admin', true) AS is_admin,
                  current_setting('app.municipio_id', true) AS municipio_id`,
        )) as Array<{ is_admin: string | null; municipio_id: string | null }>;
        gucsPorUbs.set(ubsId, {
          isAdmin: rows[0]?.is_admin ?? null,
          municipioId: rows[0]?.municipio_id ?? null,
        });
        return originalExecute(ubsId, dataRef);
      });

    const resumo = await job.executarCicloDiario(AGORA_BRT);

    expect(resumo.falhas).toBe(0);
    expect(resumo.totalUbs).toBeGreaterThanOrEqual(2);

    expect(gucsPorUbs.has(UBS_A1)).toBe(true);
    expect(gucsPorUbs.has(UBS_B1)).toBe(true);
    expect(gucsPorUbs.has(UBS_INATIVA)).toBe(false);

    expect(gucsPorUbs.get(UBS_A1)?.isAdmin).not.toBe("true");
    expect(gucsPorUbs.get(UBS_A1)?.municipioId).toBe(MUN_A);
    expect(gucsPorUbs.get(UBS_B1)?.isAdmin).not.toBe("true");
    expect(gucsPorUbs.get(UBS_B1)?.municipioId).toBe(MUN_B);

    const alertasNoBanco = await admin.query<
      Array<{
        municipio_id: string;
        ubs_id: string;
        produto_id: string;
        status: string;
      }>
    >(
      `SELECT municipio_id, ubs_id, produto_id, status
         FROM public.alertas_estoque
        WHERE municipio_id = ANY($1::uuid[])
        ORDER BY municipio_id`,
      [[MUN_A, MUN_B, MUN_INATIVO]],
    );

    expect(alertasNoBanco).toEqual([
      {
        municipio_id: MUN_A,
        ubs_id: UBS_A1,
        produto_id: P(1),
        status: "ATIVO",
      },
      {
        municipio_id: MUN_B,
        ubs_id: UBS_B1,
        produto_id: P(2),
        status: "ATIVO",
      },
    ]);
  });

  it("falha SQL real (SELECT 1/0) na 1ª UBS faz rollback nela sem impedir a 2ª UBS de gravar alerta no banco", async () => {
    const originalExecute = avaliarUseCase.execute.bind(avaliarUseCase);
    const ordemExecucao: string[] = [];

    jest
      .spyOn(avaliarUseCase, "execute")
      .mockImplementation(async (ubsId, dataRef) => {
        ordemExecucao.push(ubsId);
        if (ubsId === UBS_A1) {
          await originalExecute(ubsId, dataRef);
          await transactionContext.getManager().query(`SELECT 1/0`);
        }
        return originalExecute(ubsId, dataRef);
      });

    const resumo = await job.executarCicloDiario(AGORA_BRT);

    expect(resumo.falhas).toBe(1);
    expect(ordemExecucao.indexOf(UBS_A1)).toBeGreaterThanOrEqual(0);
    expect(ordemExecucao.indexOf(UBS_B1)).toBeGreaterThan(
      ordemExecucao.indexOf(UBS_A1),
    );
    expect(loggerMock.error).toHaveBeenCalledWith(
      expect.stringContaining(UBS_A1),
      expect.any(String),
    );

    const alertasMunA = await admin.query<Array<{ id: string }>>(
      `SELECT id FROM public.alertas_estoque WHERE municipio_id = $1::uuid`,
      [MUN_A],
    );
    expect(alertasMunA).toHaveLength(0);

    const alertasMunB = await admin.query<
      Array<{ municipio_id: string; ubs_id: string; produto_id: string }>
    >(
      `SELECT municipio_id, ubs_id, produto_id
         FROM public.alertas_estoque
        WHERE municipio_id = $1::uuid`,
      [MUN_B],
    );
    expect(alertasMunB).toEqual([
      {
        municipio_id: MUN_B,
        ubs_id: UBS_B1,
        produto_id: P(2),
      },
    ]);
  });
});
