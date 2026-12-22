import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * [RF026 / Soft Delete / Privilégio Mínimo]:
 * 1. Adiciona coluna `ativo` na tabela `unidades_saude` para suportar inativação e reativação lógica.
 * 2. Concede `INSERT, UPDATE` (sem `DELETE`) na tabela `municipios` para `farmaubs_app`,
 *    viabilizando cadastro, edição e soft delete de municípios pelo administrador.
 */
export class AddAtivoToUnidadesSaude1793400000000
  implements MigrationInterface
{
  name = "AddAtivoToUnidadesSaude1793400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE unidades_saude
      ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true
    `);

    await queryRunner.query(`
      GRANT INSERT, UPDATE ON TABLE municipios TO farmaubs_app
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE INSERT, UPDATE ON TABLE municipios FROM farmaubs_app
    `);

    await queryRunner.query(`
      ALTER TABLE unidades_saude
      DROP COLUMN IF EXISTS ativo
    `);
  }
}
