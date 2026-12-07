import type { CicloAtivoResponseDto, CicloHistoricoItemDto } from "@farmaubs/shared";
import { fetchApi, mensagemErro } from "./api";
import { lerCicloAtivo, lerHistoricoInventario, textoErroHttp } from "../screens/inventario/inventario-visao";

const MENSAGEM_CICLO = "Não foi possível carregar o inventário da unidade.";
const MENSAGEM_HISTORICO = "Não foi possível carregar os inventários anteriores.";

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
  async obterCicloAtivo(apiBaseUrl: string): Promise<CicloAtivoResponseDto | null> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos/ativo`);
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
  async listarHomologados(apiBaseUrl: string): Promise<CicloHistoricoItemDto[]> {
    // shortcut: a API não filtra HOMOLOGADO; os 3 saem da primeira página de 20.
    const res = await fetchApi(`${apiBaseUrl}/api/v1/inventario/ciclos?limit=20`);
    if (!res.ok) throw new Error(textoErroHttp(res.status, await mensagemErro(res, MENSAGEM_HISTORICO), MENSAGEM_HISTORICO));
    const dados = lerHistoricoInventario(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_HISTORICO);
    return dados;
  },
};
