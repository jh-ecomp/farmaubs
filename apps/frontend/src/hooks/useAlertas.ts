import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AtualizarParametrosOperacionaisComando,
  ListarAlertasQueryDto,
} from "@farmaubs/shared";
import { alertasService } from "../services/alertas.service";
import { obterUnidadeAtivaEstoque } from "../services/estoque.service";

export const ALERTAS_QUERY_KEYS = {
  all: ["alertas"] as const,
  resumoPrefix: ["alertas-resumo"] as const,
  resumo: (ubsId?: string) =>
    ["alertas-resumo", obterUnidadeAtivaEstoque(ubsId)] as const,
  lista: (query: ListarAlertasQueryDto = {}, ubsId?: string) =>
    ["alertas", "lista", obterUnidadeAtivaEstoque(ubsId), query] as const,
  parametros: (ubsId?: string) =>
    ["alertas", "parametros", obterUnidadeAtivaEstoque(ubsId)] as const,
};

/**
 * [AL-05 / AL-08]: Hook TanStack Query para consultar o resumo de alertas da UBS ativa.
 * Configurado sem retentativas para degradação silenciosa quando a rota não estiver disponível.
 * @param ubsId - UUID opcional da unidade de saúde ativa.
 * @param enabled - Controla se a consulta automática deve ser executada.
 * @returns Estado reativo com `ResumoAlertasUbsDto`.
 */
export function useResumoAlertas(ubsId?: string, enabled = true) {
  return useQuery({
    queryKey: ALERTAS_QUERY_KEYS.resumo(ubsId),
    queryFn: () => alertasService.obterResumo(ubsId),
    enabled,
    retry: false,
  });
}

/**
 * [AL-05 / AL-06]: Hook TanStack Query para listagem paginada de alertas ativos da UBS.
 * @param query - Filtros de aba, severidade, apenas não lidos, busca textual e paginação.
 * @param ubsId - UUID opcional da unidade ativa.
 * @param enabled - Controla execução condicional da consulta (ex.: drawer aberto).
 * @returns Lista paginada de alertas ordenada por criticidade.
 */
export function useListarAlertas(
  query: ListarAlertasQueryDto = {},
  ubsId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ALERTAS_QUERY_KEYS.lista(query, ubsId),
    queryFn: () => alertasService.listarAlertas(query, ubsId),
    enabled,
    retry: false,
  });
}

/**
 * [AL-05 / AL-06]: Mutação para marcar um alerta individual como lido e atualizar contadores.
 * @param ubsId - UUID opcional da unidade ativa.
 * @returns Mutação TanStack Query com invalidação automática de alertas e resumo.
 */
export function useMarcarAlertaLido(ubsId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alertaId: string) =>
      alertasService.marcarAlertaLido(alertaId, ubsId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALERTAS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({
        queryKey: ALERTAS_QUERY_KEYS.resumoPrefix,
      });
    },
  });
}

/**
 * [AL-05]: Mutação para marcar todos os alertas ativos da UBS como lidos em lote.
 * @param ubsId - UUID opcional da unidade ativa.
 * @returns Mutação TanStack Query com invalidação automática de alertas e resumo.
 */
export function useMarcarTodosAlertasLidos(ubsId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => alertasService.marcarTodosLidos(ubsId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALERTAS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({
        queryKey: ALERTAS_QUERY_KEYS.resumoPrefix,
      });
    },
  });
}

/**
 * [AL-06]: Mutação para disparar reavaliação imediata do motor de alertas da UBS.
 * @param ubsId - UUID opcional da unidade ativa.
 * @returns Mutação TanStack Query atualizando resumo e listagens da Central.
 */
export function useReavaliarAlertas(ubsId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => alertasService.reavaliarAlertas(ubsId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALERTAS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({
        queryKey: ALERTAS_QUERY_KEYS.resumoPrefix,
      });
    },
  });
}

/**
 * [AL-07]: Hook TanStack Query para consultar os parâmetros operacionais da UBS ativa.
 * @param ubsId - UUID opcional da unidade ativa.
 * @param enabled - Controla execução condicional (ex.: modal aberto).
 * @returns Parâmetros vigentes e ponto de pedido calculado.
 */
export function useParametrosOperacionais(ubsId?: string, enabled = true) {
  return useQuery({
    queryKey: ALERTAS_QUERY_KEYS.parametros(ubsId),
    queryFn: () => alertasService.obterParametros(ubsId),
    enabled,
    retry: false,
  });
}

/**
 * [AL-07]: Mutação para salvar novos parâmetros operacionais da UBS e refletir o recálculo.
 * @param ubsId - UUID opcional da unidade ativa.
 * @returns Mutação TanStack Query invalidando parâmetros, alertas e resumo do sino.
 */
export function useAtualizarParametrosOperacionais(ubsId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AtualizarParametrosOperacionaisComando) =>
      alertasService.atualizarParametros(payload, ubsId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALERTAS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({
        queryKey: ALERTAS_QUERY_KEYS.resumoPrefix,
      });
    },
  });
}
