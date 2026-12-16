import type {
  AtualizarParametrosOperacionaisComando,
  AtualizarParametrosResultadoDto,
  ListarAlertasPaginadoDto,
  ListarAlertasQueryDto,
  MarcarAlertaLidoResponseDto,
  MarcarTodosAlertasLidosResponseDto,
  ParametrosOperacionaisUbsDto,
  ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import { inspectSessionExpiresHeader } from "./api";
import { obterUnidadeAtivaEstoque } from "./estoque.service";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

export class AlertasApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "AlertasApiError";
    this.status = status;
    this.data = data;
  }
}

/**
 * [NF015 / ADR-002]: Constrói os cabeçalhos padrão enviando `x-unidade-id` exigido pela API de Alertas.
 * @param ubsId - UUID opcional da unidade de saúde ativa.
 * @returns Objeto HeadersInit com Content-Type JSON e `x-unidade-id`.
 */
function criarHeadersAlertas(ubsId?: string): HeadersInit {
  const unidadeId = obterUnidadeAtivaEstoque(ubsId);
  return {
    "Content-Type": "application/json",
    "x-unidade-id": unidadeId,
  };
}

/**
 * [AL-02 / AL-03]: Extrai mensagem de erro padronizada de respostas HTTP do módulo de alertas.
 * @param res - Resposta HTTP recebida.
 * @param fallback - Mensagem padrão em português caso o corpo não traga detalhes.
 * @returns Instância de `AlertasApiError`.
 */
async function construirErroAlertas(
  res: Response,
  fallback: string,
): Promise<AlertasApiError> {
  const payload = await res.json().catch(() => ({}));
  const msg = Array.isArray(payload.message)
    ? payload.message.join("; ")
    : payload.message || fallback;
  return new AlertasApiError(msg, res.status, payload);
}

export const alertasService = {
  /**
   * [AL-03 / AL-05 / RF022 / RF023]: Consulta o resumo consolidado de alertas ativos da UBS.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Contadores de alertas abertos, não lidos, críticos e atenção.
   * @throws {AlertasApiError} Em caso de falha HTTP ou perda de rede.
   */
  async obterResumo(ubsId?: string): Promise<ResumoAlertasUbsDto> {
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas/resumo`, {
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível consultar o resumo de alertas da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao consultar resumo de alertas.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-03 / AL-06 / RF022 / RF023]: Lista os alertas ativos da UBS com filtros de aba, severidade e busca.
   * @param query - Filtros de aba (`VENCIMENTO` | `RUPTURA` | `TODOS`), severidade, leitura, busca e paginação.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Página de alertas ordenada por severidade e urgência.
   * @throws {AlertasApiError} Em caso de parâmetros inválidos ou falha de rede.
   */
  async listarAlertas(
    query: ListarAlertasQueryDto = {},
    ubsId?: string,
  ): Promise<ListarAlertasPaginadoDto> {
    const params = new URLSearchParams();
    if (query.aba) params.set("aba", query.aba);
    if (query.severidade) params.set("severidade", query.severidade);
    if (query.apenasNaoLidos !== undefined) {
      params.set("apenasNaoLidos", String(query.apenasNaoLidos));
    }
    if (query.busca && query.busca.trim().length > 0) {
      params.set("busca", query.busca.trim());
    }
    if (query.pagina) params.set("pagina", String(query.pagina));
    if (query.limite) params.set("limite", String(query.limite));

    const qs = params.toString() ? `?${params.toString()}` : "";

    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas${qs}`, {
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível listar os alertas ativos da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao listar alertas de estoque.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-03 / AL-05 / AL-06]: Marca um alerta específico da UBS como LIDO.
   * @param alertaId - UUID do alerta.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Confirmação de leitura com timestamp.
   * @throws {AlertasApiError} Se o alerta não for encontrado ou ocorrer erro de rede.
   */
  async marcarAlertaLido(
    alertaId: string,
    ubsId?: string,
  ): Promise<MarcarAlertaLidoResponseDto> {
    let res: Response;
    try {
      res = await fetch(
        `${API_BASE_URL}/alertas/${encodeURIComponent(alertaId)}/lido`,
        {
          method: "PATCH",
          credentials: "include",
          headers: criarHeadersAlertas(ubsId),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível marcar o alerta como lido.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao registrar leitura do alerta.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-03 / AL-05]: Marca todos os alertas abertos da UBS como LIDO em lote.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Total de alertas atualizados e carimbo de tempo.
   * @throws {AlertasApiError} Em caso de falha HTTP ou perda de conectividade.
   */
  async marcarTodosLidos(
    ubsId?: string,
  ): Promise<MarcarTodosAlertasLidosResponseDto> {
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas/marcar-todos-lidos`, {
        method: "POST",
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível marcar todos os alertas como lidos.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao marcar todos os alertas como lidos.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-03 / AL-06 / NF009]: Solicita reavaliação imediata do motor de alertas da UBS ativa.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Resumo atualizado dos alertas após execução do motor.
   * @throws {AlertasApiError} Se o perfil não tiver permissão (403) ou ocorrer erro de rede.
   */
  async reavaliarAlertas(ubsId?: string): Promise<ResumoAlertasUbsDto> {
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas/reavaliar`, {
        method: "POST",
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível acionar a reavaliação de alertas da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao reavaliar alertas da unidade.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-02 / AL-07 / RF027]: Consulta os parâmetros operacionais vigentes da UBS.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Parâmetros configurados (ou padrões institucionais) e ponto de pedido calculado.
   * @throws {AlertasApiError} Em caso de falha HTTP ou de rede.
   */
  async obterParametros(ubsId?: string): Promise<ParametrosOperacionaisUbsDto> {
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas/parametros`, {
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível carregar os parâmetros operacionais da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao consultar parâmetros operacionais da UBS.",
      );
    }

    return await res.json();
  },

  /**
   * [AL-02 / AL-07 / RF026 / RF027 / RF028]: Atualiza parâmetros operacionais e dispara recálculo imediato.
   * @param payload - Novos valores de limiar, estoque de segurança, lead time CAF, janela e e-mail.
   * @param ubsId - UUID opcional da UBS ativa.
   * @returns Parâmetros atualizados e resumo dos alertas abertos/resolvidos no recálculo.
   * @throws {AlertasApiError} Se houver erro de validação (400) ou restrição RBAC (403).
   */
  async atualizarParametros(
    payload: AtualizarParametrosOperacionaisComando,
    ubsId?: string,
  ): Promise<AtualizarParametrosResultadoDto> {
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/alertas/parametros`, {
        method: "PUT",
        credentials: "include",
        headers: criarHeadersAlertas(ubsId),
        body: JSON.stringify(payload),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AlertasApiError(
        "Não foi possível salvar os parâmetros operacionais da UBS.",
        0,
      );
    }

    if (!res.ok) {
      throw await construirErroAlertas(
        res,
        "Erro ao atualizar parâmetros operacionais da UBS.",
      );
    }

    return await res.json();
  },
};
