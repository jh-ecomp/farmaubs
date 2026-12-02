import type {
  FiltroMapaDivergencias,
  InventarioItemContagemDto,
  MapaDivergenciasResponseDto,
  MotivoDivergenciaInventario,
  StatusCicloInventario,
} from "@farmaubs/shared";

export const REPOSITORIO_INVENTARIO_ITENS_PORT = Symbol(
  "REPOSITORIO_INVENTARIO_ITENS_PORT",
);

export interface ItemParaContagem {
  id: string;
  cicloId: string;
  cicloStatus: StatusCicloInventario;
  quantidadeTeorica: number;
}

export interface AtualizarContagemItemParams {
  cicloId: string;
  itemId: string;
  quantidadeFisica: number;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
  conferidoPorId: string;
}

export interface ListarMapaDivergenciasParams {
  cicloId: string;
  unidadeIds: string[];
  filtro: FiltroMapaDivergencias;
  busca?: string;
}

export interface RepositorioInventarioItensPort {
  buscarCicloStatus(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<StatusCicloInventario | null>;
  buscarItensParaContagem(
    cicloId: string,
    itemIds: string[],
    unidadeIds: string[],
  ): Promise<ItemParaContagem[]>;
  atualizarContagem(
    params: AtualizarContagemItemParams,
  ): Promise<InventarioItemContagemDto>;
  atualizarContagensEmLote(
    itens: AtualizarContagemItemParams[],
  ): Promise<InventarioItemContagemDto[]>;
  listarMapaDivergencias(
    params: ListarMapaDivergenciasParams,
  ): Promise<MapaDivergenciasResponseDto>;
}
