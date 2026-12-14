import { MigrationInterface, QueryRunner } from "typeorm";

const GUC_MUNICIPIO =
  "NULLIF(current_setting('app.municipio_id', true), '')::uuid";
const GUC_UBS = "NULLIF(current_setting('app.current_ubs_id', true), '')::uuid";
const UUID_ZERO = "'00000000-0000-0000-0000-000000000000'::uuid";

const TABELAS = [
  "parametros_operacionais_ubs",
  "alertas_estoque",
  "outbox_events",
] as const;

/**
 * [AL-01 / RF022 / RF023 / RF027 / RF028 / NF015 / ADR-004 / ADR-016]:
 * Cria parametros_operacionais_ubs, alertas_estoque e outbox_events (Transactional Outbox),
 * faz o backfill de parâmetros padrão por UBS, aplica RLS por município com filtro opcional
 * de UBS e configura DML para farmaubs_app sem DELETE (soft delete via status).
 */
export class CreateAlertasParametrosOutboxSchema1793200000000 implements MigrationInterface {
  name = "CreateAlertasParametrosOutboxSchema1793200000000";

  /**
   * [AL-01 / RF027]: Aplica o schema de alertas, parâmetros por UBS e outbox.
   * @param queryRunner - Executor de queries dentro da transação da migration.
   * @returns Promise resolvida quando todas as tabelas, índices, RLS e grants forem criados.
   * @throws {QueryFailedError} Se alguma tabela de referência (municipios, unidades_saude, users, produtos, lotes) não existir.
   */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE public.parametros_operacionais_ubs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        limiar_vencimento_dias integer NOT NULL DEFAULT 90,
        estoque_seguranca_dias integer NOT NULL DEFAULT 7,
        caf_lead_time_days integer NOT NULL DEFAULT 15,
        janela_consumo_dias integer NOT NULL DEFAULT 90,
        notificar_email_vencimento boolean NOT NULL DEFAULT true,
        notificar_email_ruptura boolean NOT NULL DEFAULT true,
        atualizado_por_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_parametros_operacionais_ubs_ubs UNIQUE (ubs_id),
        CONSTRAINT chk_limiar_vencimento_dias CHECK (limiar_vencimento_dias BETWEEN 15 AND 365),
        CONSTRAINT chk_estoque_seguranca_dias CHECK (estoque_seguranca_dias BETWEEN 0 AND 90),
        CONSTRAINT chk_caf_lead_time_days CHECK (caf_lead_time_days BETWEEN 1 AND 60),
        CONSTRAINT chk_janela_consumo_dias CHECK (janela_consumo_dias IN (30, 60, 90, 180, 365))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE public.alertas_estoque (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
        lote_id uuid REFERENCES public.lotes(id) ON DELETE RESTRICT,
        tipo_alerta varchar(30) NOT NULL,
        severidade varchar(10) NOT NULL,
        status varchar(10) NOT NULL DEFAULT 'ATIVO',
        titulo varchar(180) NOT NULL,
        descricao text NOT NULL,
        saldo_atual integer NOT NULL,
        consumo_medio_diario numeric(10, 4),
        cobertura_dias integer,
        dias_para_vencer integer,
        data_validade date,
        lido_por_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
        lido_em timestamptz,
        resolvido_em timestamptz,
        motivo_resolucao varchar(120),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_alertas_tipo_alerta CHECK (
          tipo_alerta IN ('VENCIMENTO_PROXIMO', 'VENCIDO', 'RISCO_RUPTURA', 'ESTOQUE_ZERADO')
        ),
        CONSTRAINT chk_alertas_severidade CHECK (severidade IN ('ATENCAO', 'CRITICO')),
        CONSTRAINT chk_alertas_status CHECK (status IN ('ATIVO', 'LIDO', 'RESOLVIDO')),
        CONSTRAINT chk_alerta_lote_por_tipo CHECK (
          tipo_alerta NOT IN ('VENCIMENTO_PROXIMO', 'VENCIDO') OR lote_id IS NOT NULL
        ),
        CONSTRAINT chk_alerta_resolucao CHECK (
          (status = 'RESOLVIDO') = (resolvido_em IS NOT NULL)
        )
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX idx_alerta_unico_nao_resolvido
        ON public.alertas_estoque (
          ubs_id,
          tipo_alerta,
          produto_id,
          COALESCE(lote_id, ${UUID_ZERO})
        )
        WHERE status IN ('ATIVO', 'LIDO')
    `);
    await queryRunner.query(`
      CREATE INDEX idx_alertas_ubs_status_severidade
        ON public.alertas_estoque (ubs_id, status, severidade, created_at DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX idx_alertas_lote_abertos
        ON public.alertas_estoque (lote_id)
        WHERE lote_id IS NOT NULL AND status IN ('ATIVO', 'LIDO')
    `);

    await queryRunner.query(`
      CREATE TABLE public.outbox_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        aggregate_type varchar(60) NOT NULL,
        aggregate_id uuid NOT NULL,
        event_type varchar(80) NOT NULL,
        canal varchar(20) NOT NULL DEFAULT 'EMAIL',
        idempotency_key varchar(160) NOT NULL,
        payload jsonb NOT NULL,
        status varchar(12) NOT NULL DEFAULT 'PENDENTE',
        tentativas smallint NOT NULL DEFAULT 0,
        proxima_tentativa_em timestamptz NOT NULL DEFAULT now(),
        erro_mensagem text,
        processed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_outbox_idempotency_key UNIQUE (idempotency_key),
        CONSTRAINT chk_outbox_status CHECK (
          status IN ('PENDENTE', 'PROCESSANDO', 'PROCESSADO', 'FALHA')
        ),
        CONSTRAINT chk_outbox_canal CHECK (canal IN ('EMAIL')),
        CONSTRAINT chk_outbox_tentativas CHECK (tentativas >= 0)
      )
    `);
    await queryRunner.query(`
      CREATE INDEX idx_outbox_pendentes
        ON public.outbox_events (status, proxima_tentativa_em ASC)
        WHERE status = 'PENDENTE'
    `);
    await queryRunner.query(`
      CREATE INDEX idx_outbox_aggregate
        ON public.outbox_events (aggregate_type, aggregate_id)
    `);

    // Backfill ANTES de habilitar RLS. unidades_saude tem RLS forçado com bypass
    // por app.is_admin; a flag é local à transação e limpa logo após o INSERT.
    await queryRunner.query(`SELECT set_config('app.is_admin', 'true', true)`);
    await queryRunner.query(`
      INSERT INTO public.parametros_operacionais_ubs (municipio_id, ubs_id, caf_lead_time_days)
      SELECT municipio_id, id, LEAST(GREATEST(caf_lead_time_days, 1), 60)
      FROM public.unidades_saude
      ON CONFLICT (ubs_id) DO NOTHING
    `);
    await queryRunner.query(`SELECT set_config('app.is_admin', '', true)`);

    for (const table of TABELAS) {
      await queryRunner.query(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`,
      );
      await queryRunner.query(
        `ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`,
      );
      await queryRunner.query(`
        CREATE POLICY ${table}_tenant_isolation ON public.${table}
          USING (
            municipio_id = ${GUC_MUNICIPIO}
            AND (${GUC_UBS} IS NULL OR ubs_id = ${GUC_UBS})
          )
          WITH CHECK (
            municipio_id = ${GUC_MUNICIPIO}
            AND (${GUC_UBS} IS NULL OR ubs_id = ${GUC_UBS})
          )
      `);
    }

    await queryRunner.query(
      `GRANT SELECT, INSERT, UPDATE ON TABLE public.parametros_operacionais_ubs, public.alertas_estoque, public.outbox_events TO farmaubs_app`,
    );
    await queryRunner.query(
      `REVOKE DELETE ON TABLE public.parametros_operacionais_ubs, public.alertas_estoque, public.outbox_events FROM farmaubs_app`,
    );
  }

  /**
   * [AL-01]: Reverte o schema de alertas, parâmetros e outbox sem deixar resíduos.
   * @param queryRunner - Executor de queries dentro da transação da migration.
   * @returns Promise resolvida quando policies e tabelas forem removidas.
   * @throws {QueryFailedError} Se outra migration posterior depender dessas tabelas.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...TABELAS].reverse()) {
      await queryRunner.query(
        `DROP POLICY IF EXISTS ${table}_tenant_isolation ON public.${table}`,
      );
    }
    await queryRunner.query(`DROP TABLE IF EXISTS public.outbox_events`);
    await queryRunner.query(`DROP TABLE IF EXISTS public.alertas_estoque`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS public.parametros_operacionais_ubs`,
    );
  }
}
