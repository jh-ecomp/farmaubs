import { fetchApi, mensagemErro } from "./api";
import {
  caminhoAlertas,
  gravarLista,
  gravarResumo,
  lerPaginaAlertas,
  lerResumo,
  type AbaCentral,
  type PaginaAlertas,
} from "../screens/alertas/alertas-central";
import type {
  AlertaEstoqueItemDto,
  AtualizarParametrosOperacionaisComando,
  AtualizarParametrosResultadoDto,
  ParametrosOperacionaisUbsDto,
  ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import { lerParametros, lerResultadoParametros } from "../screens/alertas/parametros-ubs";

const MENSAGEM_RESUMO = "Não foi possível carregar o resumo de alertas.";
const MENSAGEM_LISTA = "Não foi possível carregar os alertas.";
const MENSAGEM_LIDO = "Não foi possível marcar o alerta como lido.";
const MENSAGEM_PARAMETROS = "Não foi possível carregar os parâmetros da UBS.";
const MENSAGEM_SALVAR = "Não foi possível atualizar os parâmetros operacionais da UBS.";

function textoErro(status: number, message: string, padrao: string): string {
  if (status === 404 && message.startsWith("Cannot ")) return padrao;
  return message || padrao;
}

async function corpoJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export const alertasService = {
  /**
   * [AL-MOB-01]: GET /api/v1/alertas/resumo
   * A UBS vai no cabeçalho x-unidade-id, gravado ao trocar a unidade.
   */
  async obterResumo(apiBaseUrl: string, ubsId: string): Promise<ResumoAlertasUbsDto> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas/resumo`);
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_RESUMO), MENSAGEM_RESUMO));
    const dados = lerResumo(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_RESUMO);
    gravarResumo(ubsId, dados);
    return dados;
  },

  /** Card do sino: até 5 não lidos, as duas abas, sem substituir a lista da Central. */
  async listarNaoLidos(apiBaseUrl: string): Promise<AlertaEstoqueItemDto[]> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas?aba=TODOS&pagina=1&limite=5&apenasNaoLidos=true`);
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_LISTA), MENSAGEM_LISTA));
    const dados = lerPaginaAlertas(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_LISTA);
    return dados.itens.slice(0, 5);
  },

  /** [AL-MOB-01]: GET /api/v1/alertas?aba=VENCIMENTO|RUPTURA */
  async listar(apiBaseUrl: string, ubsId: string, aba: AbaCentral, pagina: number): Promise<PaginaAlertas> {
    const res = await fetchApi(`${apiBaseUrl}${caminhoAlertas(aba, pagina)}`);
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_LISTA), MENSAGEM_LISTA));
    const dados = lerPaginaAlertas(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_LISTA);
    if (pagina === 1) gravarLista(ubsId, aba, dados.itens);
    return dados;
  },

  /** [AL-MOB-01]: PATCH /api/v1/alertas/:id/lido */
  async marcarLido(apiBaseUrl: string, id: string): Promise<void> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas/${encodeURIComponent(id)}/lido`, { method: "PATCH" });
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_LIDO), MENSAGEM_LIDO));
  },

  /** [AL-MOB-01]: POST /api/v1/alertas/marcar-todos-lidos */
  async marcarTodos(apiBaseUrl: string): Promise<void> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas/marcar-todos-lidos`, { method: "POST" });
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_LIDO), MENSAGEM_LIDO));
  },

  /** [AL-MOB-03]: GET /api/v1/alertas/parametros */
  async obterParametros(apiBaseUrl: string): Promise<ParametrosOperacionaisUbsDto> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas/parametros`);
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_PARAMETROS), MENSAGEM_PARAMETROS));
    const dados = lerParametros(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_PARAMETROS);
    return dados;
  },

  /** [AL-MOB-03]: PUT /api/v1/alertas/parametros */
  async salvarParametros(
    apiBaseUrl: string,
    comando: AtualizarParametrosOperacionaisComando,
  ): Promise<AtualizarParametrosResultadoDto> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/alertas/parametros`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(comando),
    });
    if (!res.ok) throw new Error(textoErro(res.status, await mensagemErro(res, MENSAGEM_SALVAR), MENSAGEM_SALVAR));
    const dados = lerResultadoParametros(await corpoJson(res));
    if (!dados) throw new Error(MENSAGEM_SALVAR);
    return dados;
  },
};
