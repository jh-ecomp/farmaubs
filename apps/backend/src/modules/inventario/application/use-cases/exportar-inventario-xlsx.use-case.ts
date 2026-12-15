import type { GeradorPlanilhaInventarioPort } from "../../domain/ports/gerador-planilha-inventario.port";
import type { RepositorioInventarioHomologacaoPort } from "../../domain/ports/inventario-homologacao.repository.port";

/**
 * [IN-04 / RF021]: Caso de uso puro para exportação do relatório de inventário mensal em planilha .xlsx.
 */
export class ExportarInventarioXlsxUseCase {
  constructor(
    private readonly repo: RepositorioInventarioHomologacaoPort,
    private readonly gerador: GeradorPlanilhaInventarioPort,
  ) {}

  /**
   * [IN-04 / RF021 / NF008]: Busca os dados do ciclo na UBS e gera o buffer .xlsx com nome padronizado.
   * @param cicloId - Identificador UUID do ciclo de inventário.
   * @param unidadeIds - Lista de UBSs autorizadas para o usuário autenticado.
   * @returns Nome do arquivo sugerido e buffer binário `.xlsx`.
   * @throws {CicloNaoEncontradoException} Se o ciclo não existir no escopo das UBSs informadas.
   */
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
