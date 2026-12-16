import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CancelarCicloInputDto,
  FiltroMapaDivergencias,
  IniciarCicloInputDto,
  SalvarContagemItemInputDto,
} from "@farmaubs/shared";
import {
  dispararDownloadArquivo,
  inventarioService,
} from "../../../services/inventario.service";

export const INVENTARIO_QUERY_KEYS = {
  all: ["inventario"] as const,
  cicloAtivo: (ubsId?: string) =>
    ["inventario", "ciclo-ativo", ubsId ?? "padrao"] as const,
  historico: (page: number, limit: number, ubsId?: string) =>
    ["inventario", "historico", page, limit, ubsId ?? "padrao"] as const,
  mapaDivergencias: (
    cicloId: string,
    filtro?: FiltroMapaDivergencias,
    busca?: string,
  ) =>
    [
      "inventario",
      "divergencias",
      cicloId,
      filtro ?? "TODOS",
      busca ?? "",
    ] as const,
  ataOficial: (cicloId: string) =>
    ["inventario", "ata", cicloId] as const,
};

/**
 * [IN-05 / RF013]: Hook TanStack Query para consultar o ciclo de inventário ativo da UBS.
 * @param ubsId - UUID opcional da unidade ativa.
 * @returns Estado reativo com `cicloAtivo` ou `null`.
 */
export function useCicloAtivo(ubsId?: string) {
  return useQuery({
    queryKey: INVENTARIO_QUERY_KEYS.cicloAtivo(ubsId),
    queryFn: () => inventarioService.consultarCicloAtivo(ubsId),
  });
}

/**
 * [IN-05 / RF014]: Hook TanStack Query para listar o histórico paginado de inventários passados.
 * @param page - Número da página atual (base 1).
 * @param limit - Quantidade de registros por página.
 * @param ubsId - UUID opcional da unidade de saúde.
 * @returns Estado reativo com lista paginada de ciclos.
 */
export function useHistoricoCiclos(page = 1, limit = 10, ubsId?: string) {
  return useQuery({
    queryKey: INVENTARIO_QUERY_KEYS.historico(page, limit, ubsId),
    queryFn: () =>
      inventarioService.listarHistoricoCiclos({ page, limit, ubsId }),
  });
}

/**
 * [IN-05 / RF013]: Mutação para iniciar um novo ciclo mensal congelando os saldos teóricos.
 * @returns Objeto de mutação com invalidação automática das queries de inventário.
 */
export function useIniciarCiclo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: IniciarCicloInputDto = {}) =>
      inventarioService.iniciarCiclo(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTARIO_QUERY_KEYS.all });
    },
  });
}

/**
 * [IN-05 / RF013]: Mutação para cancelar o ciclo de inventário em andamento com justificativa.
 * @returns Objeto de mutação com invalidação automática das queries de inventário.
 */
export function useCancelarCiclo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      cicloId,
      payload,
    }: {
      cicloId: string;
      payload: CancelarCicloInputDto;
    }) => inventarioService.cancelarCiclo(cicloId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTARIO_QUERY_KEYS.all });
    },
  });
}

/**
 * [IN-06 / IN-07 / RF013]: Hook TanStack Query para carregar os itens do ciclo para contagem e conciliação.
 * @param cicloId - UUID do ciclo em andamento.
 * @param filtros - Filtro situacional e busca textual opcional.
 * @returns Estado reativo com itens e totalizadores de divergência.
 */
export function useItensContagem(
  cicloId: string | null | undefined,
  filtros?: { filtro?: FiltroMapaDivergencias; busca?: string },
) {
  return useQuery({
    queryKey: INVENTARIO_QUERY_KEYS.mapaDivergencias(
      cicloId ?? "",
      filtros?.filtro,
      filtros?.busca,
    ),
    queryFn: () =>
      inventarioService.consultarMapaDivergencias(cicloId!, filtros),
    enabled: Boolean(cicloId),
  });
}

/**
 * [IN-06 / IN-07 / RF013]: Mutação para salvar contagem individual e justificativa sanitária de um lote.
 * @returns Objeto de mutação com invalidação automática do ciclo e mapa de conciliação.
 */
export function useSalvarContagemItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      cicloId,
      itemId,
      payload,
    }: {
      cicloId: string;
      itemId: string;
      payload: SalvarContagemItemInputDto;
    }) => inventarioService.salvarContagemItem(cicloId, itemId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTARIO_QUERY_KEYS.all });
    },
  });
}

/**
 * [IN-08 / RF013 / RF021 / RF028]: Mutação para homologar atomicamente o inventário e emitir a Ata Oficial.
 * @returns Objeto de mutação que invalida ciclos, saldos e histórico após conclusão.
 */
export function useHomologarInventario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cicloId: string) => inventarioService.homologarCiclo(cicloId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTARIO_QUERY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: ["estoque"] });
      queryClient.invalidateQueries({ queryKey: ["alertas"] });
      queryClient.invalidateQueries({ queryKey: ["alertas-resumo"] });
    },
  });
}

/**
 * [IN-08 / RF014 / RF021]: Hook TanStack Query para buscar os detalhes da Ata Oficial emitida.
 * @param cicloId - UUID do ciclo homologado.
 * @param enabled - Controla se a busca deve ser disparada (ex.: apenas com modal aberto).
 * @returns Estado reativo com `AtaInventarioDetalhadaResponseDto`.
 */
export function useAtaInventario(
  cicloId: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: INVENTARIO_QUERY_KEYS.ataOficial(cicloId ?? ""),
    queryFn: () => inventarioService.consultarAtaOficial(cicloId!),
    enabled: Boolean(cicloId) && enabled,
  });
}

/**
 * [IN-05 / IN-08 / RF021]: Mutação utilitária para exportar e baixar a planilha Excel (.xlsx) do ciclo.
 * @returns Objeto de mutação que dispara o download nativo do navegador.
 */
export function useExportarInventarioXlsx() {
  return useMutation({
    mutationFn: async ({
      cicloId,
      numeroCiclo,
    }: {
      cicloId: string;
      numeroCiclo?: string;
    }) => {
      const resultado = await inventarioService.exportarInventarioXlsx(
        cicloId,
        numeroCiclo,
      );
      dispararDownloadArquivo(resultado.blob, resultado.nomeArquivo);
      return resultado;
    },
  });
}
