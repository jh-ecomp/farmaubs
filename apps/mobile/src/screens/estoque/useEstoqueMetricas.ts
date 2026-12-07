import { useCallback, useEffect, useRef, useState } from "react";
import type { EstoqueMetricasResponseDto } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { estoqueService } from "../../services/estoque.service";
import { comTempoLimite, ESPERA_ESTOQUE_MS } from "./estoque-metricas";
import { MENSAGEM_REDE } from "../login-form";

/**
 * [ES-MOB-01]: Carrega os indicadores da UBS ativa.
 * Sem TanStack Query: o app mobile ainda consulta a API direto, como dispensação e recebimento.
 * @param apiBaseUrl - Origem da API.
 * @param unidadeId - UBS ativa, ou null enquanto o seletor não resolve.
 * @param semConexao - True quando o banner offline está aberto.
 * @returns Métricas, falha e a função do pull-to-refresh.
 */
export function useEstoqueMetricas(apiBaseUrl: string, unidadeId: string | null, semConexao: boolean) {
  const [metricas, setMetricas] = useState<EstoqueMetricasResponseDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ordem = useRef(0);

  const carregar = useCallback(async (gesto: boolean) => {
    if (!unidadeId) {
      setCarregando(false);
      setAtualizando(false);
      setErro("Selecione a UBS ativa para ver o estoque.");
      return;
    }
    if (semConexao) {
      ordem.current += 1;
      setCarregando(false);
      setAtualizando(false);
      setErro(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    const ticket = ++ordem.current;
    if (gesto) setAtualizando(true);
    else setCarregando(true);
    setErro(null);
    try {
      const dados = await comTempoLimite(
        estoqueService.obterMetricas(apiBaseUrl, unidadeId),
        ESPERA_ESTOQUE_MS,
        new TempoEsgotado(),
      );
      if (ticket !== ordem.current) return;
      setMetricas(dados);
    } catch (falha) {
      if (ticket !== ordem.current || falha instanceof SessaoExpirada) return;
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      if (ticket === ordem.current) {
        setCarregando(false);
        setAtualizando(false);
      }
    }
  }, [apiBaseUrl, unidadeId, semConexao]);

  useEffect(() => {
    void carregar(false);
  }, [carregar]);

  return { metricas, carregando, atualizando, erro, recarregar: () => carregar(true) };
}
