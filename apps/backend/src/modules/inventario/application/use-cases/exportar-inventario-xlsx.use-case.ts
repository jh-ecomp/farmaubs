import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";
import type { ExcelJsGeradorPlanilhaInventarioService } from "../../infrastructure/services/exceljs-gerador-planilha-inventario.service";

export class ExportarInventarioXlsxUseCase {
  constructor(
    private readonly repo: RepositorioInventarioHomologacaoPort,
    private readonly gerador: Pick<
      ExcelJsGeradorPlanilhaInventarioService,
      "gerarBuffer"
    >,
  ) {}

  async execute(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<{ filename: string; buffer: Buffer }> {
    const dados = await this.repo.buscarDadosExportacaoXlsx(
      cicloId,
      unidadeIds,
    );
    const buffer = await this.gerador.gerarBuffer(dados);
    const slug = dados.numeroCiclo.replace(/[^a-zA-Z0-9_-]/g, "-");
    return {
      filename: `inventario-${slug}.xlsx`,
      buffer,
    };
  }
}
