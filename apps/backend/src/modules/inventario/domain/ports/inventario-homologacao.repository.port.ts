import type {
  AtaInventarioDetalhadaResponseDto,
  HomologarInventarioResponseDto,
  MotivoDivergenciaInventario,
  StatusCicloInventario,
} from "@farmaubs/shared";

export const REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT = Symbol(
  "REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT",
);

export interface HomologarCicloParams {
  cicloId: string;
  usuarioId: string;
  unidadeIds: string[];
}

export interface ItemExportacaoXlsx {
  medicamento: string;
  principioAtivo: string;
  fabricante: string;
  numeroLote: string;
  dataValidade: string;
  quantidadeTeorica: number;
  quantidadeFisica: number | null;
  divergencia: number | null;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
}

export interface DadosExportacaoXlsx {
  cicloId: string;
  numeroCiclo: string;
  status: StatusCicloInventario;
  iniciadoEm: string;
  homologadoEm: string | null;
  numeroAta: string | null;
  ubsNome: string;
  municipioNome: string;
  responsavelNome: string;
  itens: ItemExportacaoXlsx[];
}

export interface RepositorioInventarioHomologacaoPort {
  homologarCicloAtomico(
    params: HomologarCicloParams,
  ): Promise<HomologarInventarioResponseDto>;
  buscarAtaDetalhada(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<AtaInventarioDetalhadaResponseDto>;
  buscarDadosExportacaoXlsx(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<DadosExportacaoXlsx>;
}
