import { MigrationInterface, QueryRunner } from "typeorm";

const GUC_MUNICIPIO =
  "NULLIF(current_setting('app.municipio_id', true), '')::uuid";

/**
 * [IN-01 / RF013 / RF028 / NF015 / ADR-002 / ADR-016]:
 * Cria o schema de inventário mensal (ciclos_inventario, inventario_itens, atas_inventario),
 * atualiza a constraint de tipos em movimentacoes_estoque, aplica RLS por município
 * e configura permissões DML para a role farmaubs_app (atas_inventario INSERT-only).
 */
export class CreateInventarioTables1793000000000 implements MigrationInterface {
  name = "CreateInventarioTables1793000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE public.status_ciclo_inventario AS ENUM (
        'EM_ANDAMENTO',
        'HOMOLOGADO',
        'CANCELADO'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE public.motivo_divergencia_inventario AS ENUM (
        'VALIDADE_VENCIDA',
        'AVARIA_QUEBRA',
        'EXTRAVIO',
        'ERRO_DIGITACAO',
        'ERRO_CONFERENCIA_ENTRADA',
        'DISPENSA_NAO_EFETIVADA',
        'ENTREGA_CAF_SEM_CONFERENCIA',
        'OUTROS'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE public.ciclos_inventario (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        aberto_por_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
        homologado_por_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
        numero_ciclo varchar(30) NOT NULL,
        status public.status_ciclo_inventario NOT NULL DEFAULT 'EM_ANDAMENTO',
        iniciado_em timestamptz NOT NULL DEFAULT now(),
        homologado_em timestamptz,
        observacoes_abertura text,
        motivo_cancelamento text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX idx_ciclo_ativo_por_ubs
        ON public.ciclos_inventario (ubs_id)
        WHERE status = 'EM_ANDAMENTO'
    `);
    await queryRunner.query(
      `CREATE INDEX idx_ciclos_inventario_ubs_iniciado ON public.ciclos_inventario (ubs_id, iniciado_em DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE public.inventario_itens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ciclo_id uuid NOT NULL REFERENCES public.ciclos_inventario(id) ON DELETE CASCADE,
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
        lote_id uuid NOT NULL REFERENCES public.lotes(id) ON DELETE RESTRICT,
        quantidade_teorica integer NOT NULL,
        quantidade_fisica integer,
        divergencia integer GENERATED ALWAYS AS (quantidade_fisica - quantidade_teorica) STORED,
        motivo_divergencia public.motivo_divergencia_inventario,
        justificativa_divergencia text,
        conferido_por_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
        conferido_em timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_ciclo_lote UNIQUE (ciclo_id, lote_id)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX idx_inventario_itens_ciclo_divergencia ON public.inventario_itens (ciclo_id, divergencia)`,
    );

    await queryRunner.query(`
      CREATE TABLE public.atas_inventario (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ciclo_id uuid NOT NULL UNIQUE REFERENCES public.ciclos_inventario(id) ON DELETE RESTRICT,
        municipio_id uuid NOT NULL REFERENCES public.municipios(id) ON DELETE RESTRICT,
        ubs_id uuid NOT NULL REFERENCES public.unidades_saude(id) ON DELETE RESTRICT,
        numero_ata varchar(40) NOT NULL,
        data_emissao timestamptz NOT NULL DEFAULT now(),
        farmaceutico_responsavel_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
        total_itens_conferidos integer NOT NULL,
        total_itens_com_divergencia integer NOT NULL,
        total_unidades_sobra integer NOT NULL,
        total_unidades_falta integer NOT NULL,
        hash_integridade varchar(64) NOT NULL,
        conteudo_declaracao text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      ALTER TABLE public.movimentacoes_estoque
      DROP CONSTRAINT IF EXISTS chk_movimentacoes_estoque_tipo_movimentacao
    `);
    await queryRunner.query(`
      ALTER TABLE public.movimentacoes_estoque
      ADD CONSTRAINT chk_movimentacoes_estoque_tipo_movimentacao
      CHECK (
        tipo_movimentacao IN (
          'ENTRADA_RECEBIMENTO',
          'ESTORNO_RECEBIMENTO',
          'SAIDA_DISPENSACAO',
          'ENTRADA_ESTORNO_DISPENSACAO',
          'AJUSTE_ENTRADA',
          'AJUSTE_SAIDA',
          'AJUSTE_ENTRADA_INVENTARIO',
          'AJUSTE_SAIDA_INVENTARIO'
        )
      )
    `);

    for (const table of [
      "ciclos_inventario",
      "inventario_itens",
      "atas_inventario",
    ]) {
      await queryRunner.query(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`,
      );
      await queryRunner.query(
        `ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`,
      );
      await queryRunner.query(`
        CREATE POLICY ${table}_tenant_isolation ON public.${table}
          USING (municipio_id = ${GUC_MUNICIPIO})
          WITH CHECK (municipio_id = ${GUC_MUNICIPIO})
      `);
    }

    await queryRunner.query(
      `GRANT SELECT, INSERT, UPDATE ON TABLE public.ciclos_inventario, public.inventario_itens TO farmaubs_app`,
    );
    await queryRunner.query(
      `REVOKE DELETE ON TABLE public.ciclos_inventario, public.inventario_itens FROM farmaubs_app`,
    );
    await queryRunner.query(
      `GRANT SELECT, INSERT ON TABLE public.atas_inventario TO farmaubs_app`,
    );
    await queryRunner.query(
      `REVOKE UPDATE, DELETE ON TABLE public.atas_inventario FROM farmaubs_app`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      "atas_inventario",
      "inventario_itens",
      "ciclos_inventario",
    ]) {
      await queryRunner.query(
        `DROP POLICY IF EXISTS ${table}_tenant_isolation ON public.${table}`,
      );
    }

    await queryRunner.query(`
      ALTER TABLE public.movimentacoes_estoque
      DROP CONSTRAINT IF EXISTS chk_movimentacoes_estoque_tipo_movimentacao
    `);
    await queryRunner.query(`
      ALTER TABLE public.movimentacoes_estoque
      ADD CONSTRAINT chk_movimentacoes_estoque_tipo_movimentacao
      CHECK (
        tipo_movimentacao IN (
          'ENTRADA_RECEBIMENTO',
          'ESTORNO_RECEBIMENTO',
          'SAIDA_DISPENSACAO',
          'ENTRADA_ESTORNO_DISPENSACAO',
          'AJUSTE_ENTRADA',
          'AJUSTE_SAIDA'
        )
      )
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS public.atas_inventario`);
    await queryRunner.query(`DROP TABLE IF EXISTS public.inventario_itens`);
    await queryRunner.query(`DROP TABLE IF EXISTS public.ciclos_inventario`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS public.motivo_divergencia_inventario`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS public.status_ciclo_inventario`,
    );
  }
}
