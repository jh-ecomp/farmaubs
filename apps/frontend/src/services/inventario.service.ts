import type {
  AtaInventarioDetalhadaResponseDto,
  CancelarCicloInputDto,
  CicloAtivoResponseDto,
  CicloHistoricoItemDto,
  ConsultarCicloAtivoResponseDto,
  FiltroMapaDivergencias,
  HistoricoCiclosResponseDto,
  HomologarInventarioResponseDto,
  IniciarCicloInputDto,
  InventarioItemContagemDto,
  MapaDivergenciasResponseDto,
  SalvarContagemItemInputDto,
  SincronizarContagensLoteInputDto,
} from "@farmaubs/shared";
import { inspectSessionExpiresHeader } from "./api";
import { obterUnidadeAtivaEstoque } from "./estoque.service";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

export class InventarioApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "InventarioApiError";
    this.status = status;
    this.data = data;
  }
}

const JSON_HEADERS: HeadersInit = {
  "Content-Type": "application/json",
};

/**
 * [NF015 / ADR-002]: Resolve o UUID da UBS ativa para operações de inventário mensal.
 * @param ubsIdExplicita - UUID da UBS informado pelo chamador, se disponível.
 * @returns UUID da unidade ativa da sessão ou identificador padrão da unidade piloto.
 */
export function obterUnidadeAtivaInventario(ubsIdExplicita?: string): string {
  return obterUnidadeAtivaEstoque(ubsIdExplicita);
}

/**
 * [IN-04 / IN-08]: Extrai a mensagem de erro estruturada de respostas HTTP de inventário.
 * @param res - Objeto Response da API REST.
 * @param fallback - Mensagem padrão em português caso o corpo não traga detalhes.
 * @returns Erro tipado com status HTTP e payload original.
 */
async function construirErroInventario(
  res: Response,
  fallback: string,
): Promise<InventarioApiError> {
  const payload = await res.json().catch(() => ({}));
  const msg = Array.isArray(payload.message)
    ? payload.message.join("; ")
    : payload.message || fallback;
  return new InventarioApiError(msg, res.status, payload);
}

/**
 * [IN-05 / IN-08 / RF021]: Aciona o download nativo de um Blob no navegador sem redirecionar a aba.
 * @param blob - Conteúdo binário do arquivo (.xlsx).
 * @param nomeArquivo - Nome sugerido para o arquivo salvo localmente.
 */
export function dispararDownloadArquivo(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const inventarioService = {
  /**
   * [IN-02 / IN-05 / RF013]: Consulta o ciclo de inventário atualmente EM_ANDAMENTO na UBS.
   * @param ubsId - UUID opcional da unidade de saúde ativa.
   * @returns Envelope `{ cicloAtivo }` contendo os indicadores de progresso ou `null`.
   * @throws {InventarioApiError} Em caso de falha HTTP ou perda de rede.
   */
  async consultarCicloAtivo(
    ubsId?: string,
  ): Promise<ConsultarCicloAtivoResponseDto> {
    const uid = obterUnidadeAtivaInventario(ubsId);
    const params = new URLSearchParams({ ubsId: uid });
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/ativo?${params.toString()}`,
        {
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível consultar o ciclo ativo de inventário da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao consultar ciclo de inventário ativo.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-02 / IN-05 / RF014]: Lista o histórico paginado de ciclos de inventário da UBS.
   * @param params - Página, limite por página e identificador da UBS.
   * @returns Lista paginada de ciclos com status, responsáveis e divergências.
   * @throws {InventarioApiError} Em caso de falha HTTP ou de conectividade.
   */
  async listarHistoricoCiclos(params?: {
    page?: number;
    limit?: number;
    ubsId?: string;
  }): Promise<HistoricoCiclosResponseDto> {
    const uid = obterUnidadeAtivaInventario(params?.ubsId);
    const qs = new URLSearchParams({
      ubsId: uid,
      page: String(params?.page ?? 1),
      limit: String(params?.limit ?? 10),
    });

    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/inventario/ciclos?${qs.toString()}`, {
        credentials: "include",
        headers: JSON_HEADERS,
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível carregar o histórico de inventários da unidade.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao listar histórico de inventários.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-02 / IN-05 / RF013]: Inicia um novo ciclo de inventário congelando o snapshot de saldos teóricos.
   * @param payload - Observações opcionais de abertura e UUID da UBS.
   * @returns Dados do novo ciclo iniciado com status EM_ANDAMENTO.
   * @throws {InventarioApiError} Se já existir ciclo ativo (409) ou perfil sem permissão (403).
   */
  async iniciarCiclo(
    payload: IniciarCicloInputDto = {},
  ): Promise<CicloAtivoResponseDto> {
    const body: IniciarCicloInputDto = {
      ...payload,
      ubsId: obterUnidadeAtivaInventario(payload.ubsId),
    };

    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/inventario/ciclos`, {
        method: "POST",
        credentials: "include",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível conectar ao servidor para iniciar o inventário mensal.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Não foi possível iniciar um novo ciclo de inventário.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-02 / IN-05 / RF013]: Cancela um ciclo de inventário em andamento sem alterar saldos físicos.
   * @param cicloId - UUID do ciclo em andamento.
   * @param payload - Motivo obrigatório do cancelamento (mínimo de 10 caracteres).
   * @returns Registro atualizado do ciclo cancelado.
   * @throws {InventarioApiError} Em caso de motivo curto (400) ou ciclo já encerrado (409).
   */
  async cancelarCiclo(
    cicloId: string,
    payload: CancelarCicloInputDto,
  ): Promise<CicloHistoricoItemDto> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/cancelar`,
        {
          method: "POST",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(payload),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível conectar ao servidor para cancelar o ciclo.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Não foi possível cancelar o ciclo de inventário.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-03 / IN-06 / IN-07 / RF013]: Consulta os itens do ciclo para contagem física e mapa de conciliação.
   * @param cicloId - UUID do ciclo consultado.
   * @param filtros - Filtro situacional e termo de busca textual opcional.
   * @returns Mapa consolidado com totalizadores e lista de itens por lote.
   * @throws {InventarioApiError} Caso o ciclo não seja encontrado ou ocorra falha de rede.
   */
  async consultarMapaDivergencias(
    cicloId: string,
    filtros?: { filtro?: FiltroMapaDivergencias; busca?: string },
  ): Promise<MapaDivergenciasResponseDto> {
    const qs = new URLSearchParams();
    if (filtros?.filtro && filtros.filtro !== "TODOS") {
      qs.set("filtro", filtros.filtro);
    }
    if (filtros?.busca && filtros.busca.trim().length > 0) {
      qs.set("busca", filtros.busca.trim());
    }
    const sufixo = qs.toString() ? `?${qs.toString()}` : "";

    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/divergencias${sufixo}`,
        {
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível carregar os itens de contagem do inventário.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao consultar mapa de conciliação do inventário.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-03 / IN-06 / NF005]: Sincroniza contagens físicas em rascunho em lote (autosave incremental).
   * Permite persistir contagens mesmo antes do preenchimento da justificativa sanitária.
   * @param cicloId - UUID do ciclo ativo.
   * @param payload - Lista de itens com quantidade física e justificativas opcionais.
   * @returns Quantidade sincronizada e itens atualizados pelo servidor.
   * @throws {InventarioApiError} Em caso de perda de conectividade ou ciclo fechado.
   */
  async sincronizarContagensLote(
    cicloId: string,
    payload: SincronizarContagensLoteInputDto,
  ): Promise<{ sincronizados: number; items: InventarioItemContagemDto[] }> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/contagens-lote`,
        {
          method: "PUT",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(payload),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Falha de rede ao sincronizar rascunho de contagens.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao sincronizar contagens físicas em rascunho.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-03 / IN-07 / RF013]: Registra individualmente a contagem e a justificativa sanitária de um lote.
   * @param cicloId - UUID do ciclo em andamento.
   * @param itemId - UUID do item de inventário.
   * @param payload - Quantidade física, motivo regulamentar e justificativa textual.
   * @returns Item atualizado com divergência e situação (`CONFORME` ou `JUSTIFICADO`).
   * @throws {InventarioApiError} Se faltar justificativa obrigatória ou motivo OUTROS < 15 caracteres (400).
   */
  async salvarContagemItem(
    cicloId: string,
    itemId: string,
    payload: SalvarContagemItemInputDto,
  ): Promise<InventarioItemContagemDto> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/itens/${encodeURIComponent(itemId)}/contagem`,
        {
          method: "PUT",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(payload),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Falha de conexão ao salvar justificativa do item.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Não foi possível salvar a contagem e justificativa do item.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-04 / IN-08 / RF013 / RF021 / RF028]: Homologa atomicamente o ciclo de inventário,
   * ajustando os saldos dos lotes e gerando a Ata Oficial com hash SHA-256.
   * @param cicloId - UUID do ciclo pronto para homologação.
   * @returns Dados da homologação e metadados da Ata Oficial emitida.
   * @throws {InventarioApiError} Se restarem itens sem contagem ou sem justificativa (422).
   */
  async homologarCiclo(
    cicloId: string,
  ): Promise<HomologarInventarioResponseDto> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/homologar`,
        {
          method: "POST",
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível conectar ao servidor para homologar o inventário.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Não foi possível homologar o ciclo de inventário.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-04 / IN-08 / RF014 / RF021]: Consulta os detalhes completos da Ata Oficial emitida para um ciclo.
   * @param cicloId - UUID do ciclo homologado.
   * @returns Ata Oficial detalhada com cabeçalho da UBS, hash SHA-256, divergências e termo de declaração.
   * @throws {InventarioApiError} Caso a ata não seja encontrada (404) ou ocorra falha de rede.
   */
  async consultarAtaOficial(
    cicloId: string,
  ): Promise<AtaInventarioDetalhadaResponseDto> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/ata`,
        {
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível carregar a Ata Oficial deste inventário.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao consultar a Ata Oficial de Inventário.",
      );
    }

    return await res.json();
  },

  /**
   * [IN-04 / IN-05 / IN-08 / RF021]: Faz o download binário do relatório consolidado de inventário em .xlsx.
   * @param cicloId - UUID do ciclo a exportar.
   * @param numeroCiclo - Código legível opcional para compor o nome padrão do arquivo.
   * @returns Blob binário da planilha Excel e nome do arquivo sugerido.
   * @throws {InventarioApiError} Se o ciclo não existir ou ocorrer erro na geração.
   */
  async exportarInventarioXlsx(
    cicloId: string,
    numeroCiclo?: string,
  ): Promise<{ blob: Blob; nomeArquivo: string }> {
    const slug = (numeroCiclo || cicloId).replace(/[^a-zA-Z0-9_-]/g, "_");
    const nomePadrao = `inventario_mensal_${slug}.xlsx`;

    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/inventario/ciclos/${encodeURIComponent(cicloId)}/exportar-xlsx`,
        {
          credentials: "include",
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new InventarioApiError(
        "Não foi possível baixar a planilha Excel (.xlsx) do inventário.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroInventario(
        res,
        "Erro ao exportar planilha Excel do inventário.",
      );
    }

    const disposition = res.headers.get("Content-Disposition") || "";
    const matchFilename = /filename="?([^";]+)"?/i.exec(disposition);
    const blob = await res.blob();

    return {
      blob,
      nomeArquivo: matchFilename?.[1] || nomePadrao,
    };
  },
};
