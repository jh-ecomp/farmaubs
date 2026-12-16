import type { AjusteEstoqueResultadoDto, ConsultarSaldosQueryDto, EstoqueMetricasResponseDto, RastreabilidadeLoteDto, RegistrarAjusteLoteInputDto } from "@farmaubs/shared";
import { fetchApi, mensagemErro } from "./api";
import { lerAjuste } from "../screens/estoque/ajuste-estoque";
import { lerRastreabilidade } from "../screens/estoque/rastreabilidade-lote";
import {
  lerMetricas,
  lerPaginaEstoque,
  queryStringSaldos,
  type PaginaEstoque,
} from "../screens/estoque/estoque-metricas";

const MENSAGEM_METRICAS = "Não foi possível carregar os indicadores de estoque.";
const MENSAGEM_SALDOS = "Não foi possível carregar os medicamentos do estoque.";
const MENSAGEM_AJUSTE = "Não foi possível registrar o ajuste no lote.";
const MENSAGEM_RASTREIO = "Não foi possível carregar a ficha de rastreabilidade.";

async function corpoJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export const estoqueService = {
  /**
   * [ES-MOB-01]: GET /api/v1/estoque/metricas?unidadeId=
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param unidadeId - UBS ativa.
   * @returns Indicadores da unidade.
   */
  async obterMetricas(apiBaseUrl: string, unidadeId: string): Promise<EstoqueMetricasResponseDto> {
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/estoque/metricas?unidadeId=${encodeURIComponent(unidadeId)}`,
    );
    if (!res.ok) throw new Error(await mensagemErro(res, MENSAGEM_METRICAS));
    const dados = lerMetricas(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_METRICAS);
    return dados;
  },

  /**
   * [ES-MOB-01 / ES-MOB-03]: GET /api/v1/estoque/saldos com busca, chip, categoria e página.
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param consulta - Página já montada por consultaSaldos.
   * @returns Medicamentos da página, com os lotes de cada um.
   */
  async consultarSaldos(apiBaseUrl: string, consulta: ConsultarSaldosQueryDto): Promise<PaginaEstoque> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/estoque/saldos${queryStringSaldos(consulta)}`);
    if (!res.ok) throw new Error(await mensagemErro(res, MENSAGEM_SALDOS));
    const dados = lerPaginaEstoque(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_SALDOS);
    return dados;
  },

  /**
   * [ES-MOB-04]: POST /api/v1/estoque/lotes/:loteId/ajustes
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param loteId - Lote aberto no formulário.
   * @param payload - Tipo, quantidade, motivo e justificativa.
   * @returns Saldo novo do lote.
   */
  async registrarAjuste(apiBaseUrl: string, loteId: string, payload: RegistrarAjusteLoteInputDto): Promise<AjusteEstoqueResultadoDto> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/estoque/lotes/${encodeURIComponent(loteId)}/ajustes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await mensagemErro(res, MENSAGEM_AJUSTE));
    const dados = lerAjuste(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_AJUSTE);
    return dados;
  },

  /**
   * [ES-MOB-05]: GET /api/v1/estoque/lotes/:loteId/rastreabilidade
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param loteId - Lote tocado em Rastrear.
   * @returns Linha do tempo na ordem da API, do mais antigo ao mais novo.
   */
  async consultarRastreabilidade(apiBaseUrl: string, loteId: string): Promise<RastreabilidadeLoteDto> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/estoque/lotes/${encodeURIComponent(loteId)}/rastreabilidade`);
    if (!res.ok) throw new Error(await mensagemErro(res, MENSAGEM_RASTREIO));
    const dados = lerRastreabilidade(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_RASTREIO);
    return dados;
  },
};
