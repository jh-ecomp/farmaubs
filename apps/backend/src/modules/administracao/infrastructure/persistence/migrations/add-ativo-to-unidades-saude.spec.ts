import type { QueryRunner } from "typeorm";
import { AddAtivoToUnidadesSaude1793400000000 } from "./1793400000000AddAtivoToUnidadesSaude";

describe("AddAtivoToUnidadesSaude1793400000000", () => {
  it("deve adicionar coluna ativo em unidades_saude e conceder INSERT/UPDATE em municipios para farmaubs_app", async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    const queryRunner = { query } as unknown as QueryRunner;
    const migration = new AddAtivoToUnidadesSaude1793400000000();

    await migration.up(queryRunner);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        "ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true",
      ),
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        "GRANT INSERT, UPDATE ON TABLE municipios TO farmaubs_app",
      ),
    );

    await migration.down(queryRunner);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        "REVOKE INSERT, UPDATE ON TABLE municipios FROM farmaubs_app",
      ),
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("DROP COLUMN IF EXISTS ativo"),
    );
  });
});
