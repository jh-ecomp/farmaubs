import type { CicloAtivoResponseDto, CicloHistoricoItemDto, SalvarContagemItemInputDto } from "@farmaubs/shared";
import { fetchApi, mensagemErro } from "./api";
import { lerAta, lerCicloAtivo, lerHistoricoInventario, lerHomologacao, lerItensContagem, textoErroHttp, type AtaResumo, type HomologacaoEmitida, type ItemContagemResumo } from "../screens/inventario/inventario-visao";

const MENSAGEM_CICLO = "Não foi possível carregar o inventário da unidade.";
const MENSAGEM_HISTORICO = "Não foi possível carregar os inventários anteriores.";
const MENSAGEM_ATA = "Não foi possível carregar a ata deste inventário.";
const MENSAGEM_ITENS = "Não foi possível carregar as caixas deste ciclo.";
const MENSAGEM_SALVAR = "Não foi possível salvar a contagem.";
const MENSAGEM_JUSTIFICATIVA = "Não foi possível salvar a justificativa.";
const MENSAGEM_HOMOLOGAR = "Não foi possível homologar o ciclo de inventário.";

function comUbs(url: string, ubsId: string | null): string {
  if (!ubsId) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}ubsId=${encodeURIComponent(ubsId)}`;
}

async function corpoJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export const inventarioService = {
  /**
   * [IN-MOB-01]: GET /api/v1/inventario/ciclos/ativo
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @returns O ciclo em andamento, ou null quando a UBS não tem um.
   */
  async obterCicloAtivo(apiBaseUrl: string, ubsId: string | null): Promise<CicloAtivoResponseDto | null> {
    const res = await fetchApi(comUbs(`${apiBaseUrl}/api/v1/inventario/ciclos/ativo`, ubsId));
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_CICLO), MENSAGEM_CICLO));
    const dados = lerCicloAtivo(await corpoJson(res));
    if (dados === undefined) throw new Error(MENSAGEM_CICLO);
    return dados;
  },

  /**
   * [IN-MOB-01]: GET /api/v1/inventario/ciclos — só os três últimos homologados.
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @returns Até três atas já fechadas.
   */
  async listarHomologados(apiBaseUrl: string, ubsId: string | null): Promise<CicloHistoricoItemDto[]> {
    // shortcut: a API não filtra HOMOLOGADO; os 3 saem da primeira página de 20.
    const res = await fetchApi(comUbs(`${apiBaseUrl}/api/v1/inventario/ciclos?limit=20`, ubsId));
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_HISTORICO), MENSAGEM_HISTORICO));
    const dados = lerHistoricoInventario(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_HISTORICO);
    return dados;
  },

  /**
   * [IN-MOB-01]: GET /api/v1/inventario/ciclos/:id/ata
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param cicloId - Ciclo homologado escolhido na lista.
   * @returns Número da ata, farmacêutico, sobras e faltas.
   */
  /**
   * [IN-MOB-01]: GET /api/v1/inventario/ciclos/:id/divergencias?filtro=TODOS
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param cicloId - Ciclo em andamento aberto na visão geral.
   * @returns Caixas do ciclo, conferidas ou não.
   */
  async listarItens(apiBaseUrl: string, cicloId: string): Promise<ItemContagemResumo[]> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos/${encodeURIComponent(cicloId)}/divergencias?filtro=TODOS`);
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_ITENS), MENSAGEM_ITENS));
    const dados = lerItensContagem(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_ITENS);
    return dados;
  },

  /**
   * [IN-MOB-02]: PUT /api/v1/inventario/ciclos/:id/contagens-lote
   * O PUT de um item recusa contagem diferente do teórico sem justificativa. O rascunho vai neste lote.
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param cicloId - Ciclo em andamento.
   * @param itens - Quantidades físicas ainda não confirmadas no servidor.
   * @returns Itens que o servidor gravou.
   */
  async salvarContagens(
    apiBaseUrl: string,
    cicloId: string,
    itens: {
      itemId: string;
      quantidadeFisica: number;
      motivoDivergencia?: SalvarContagemItemInputDto["motivoDivergencia"];
      justificativaDivergencia?: string;
    }[],
  ): Promise<ItemContagemResumo[]> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos/${encodeURIComponent(cicloId)}/contagens-lote`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens }),
    });
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_SALVAR), MENSAGEM_SALVAR));
    const dados = lerItensContagem(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_SALVAR);
    return dados;
  },

  /**
   * [IN-MOB-03]: PUT /api/v1/inventario/ciclos/:id/itens/:itemId/contagem
   * Este PUT exige motivo e texto quando a quantidade difere do teórico.
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param cicloId - Ciclo em andamento.
   * @param itemId - Lote divergente.
   * @param entrada - Quantidade física, motivo e justificativa.
   * @returns O lote gravado.
   */
  async salvarJustificativa(
    apiBaseUrl: string,
    cicloId: string,
    itemId: string,
    entrada: SalvarContagemItemInputDto,
  ): Promise<ItemContagemResumo> {
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/inventario/ciclos/${encodeURIComponent(cicloId)}/itens/${encodeURIComponent(itemId)}/contagem`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entrada),
      },
    );
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_JUSTIFICATIVA), MENSAGEM_JUSTIFICATIVA));
    const dados = lerItensContagem({ items: [await corpoJson(res)] });
    const item = dados?.[0];
    if (!item) throw new Error(MENSAGEM_JUSTIFICATIVA);
    return item;
  },

  /**
   * [IN-MOB-04]: POST /api/v1/inventario/ciclos/:id/homologar
   * Ajusta os saldos e emite a ata. Sem corpo. O servidor recusa pendência com 422.
   * @param apiBaseUrl - Origem da API, sem o sufixo /api/v1.
   * @param cicloId - Ciclo pronto para fechar.
   * @returns Número da ata, hash e os totais que o POST devolve.
   */
  async homologar(apiBaseUrl: string, cicloId: string): Promise<HomologacaoEmitida> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos/${encodeURIComponent(cicloId)}/homologar`, { method: "POST" });
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_HOMOLOGAR), MENSAGEM_HOMOLOGAR));
    const dados = lerHomologacao(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_HOMOLOGAR);
    return dados;
  },

  async obterAta(apiBaseUrl: string, cicloId: string): Promise<AtaResumo> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos/${encodeURIComponent(cicloId)}/ata`);
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_ATA), MENSAGEM_ATA));
    const dados = lerAta(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_ATA);
    return dados;
  },
};
