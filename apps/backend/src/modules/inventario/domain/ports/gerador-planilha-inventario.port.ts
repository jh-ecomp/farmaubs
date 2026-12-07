import type { DadosExportacaoXlsx } from "./inventario-homologacao.repository.port";

export const GERADOR_PLANILHA_INVENTARIO_PORT = Symbol(
  "GERADOR_PLANILHA_INVENTARIO_PORT",
);

export interface GeradorPlanilhaInventarioPort {
  gerarBuffer(dados: DadosExportacaoXlsx): Promise<Buffer>;
}
