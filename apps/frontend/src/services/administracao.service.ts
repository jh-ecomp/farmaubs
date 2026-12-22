import {
  API_ROUTES,
  type AlterarStatusMunicipioDto,
  type AlterarStatusUnidadeSaudeDto,
  type AtualizarMunicipioDto,
  type AtualizarUnidadeSaudeDto,
  type CriarMunicipioDto,
  type CriarUnidadeSaudeDto,
  type MunicipioDto,
  type UnidadeSaudeDto,
} from "@farmaubs/shared";
import { inspectSessionExpiresHeader } from "./api";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

function buildUrl(route: string): string {
  const normalizedBase = API_BASE_URL.replace(/\/+$/, "");
  if (route.startsWith(API_ROUTES.BASE_PREFIX)) {
    return `${normalizedBase}${route.slice(API_ROUTES.BASE_PREFIX.length)}`;
  }
  return `${normalizedBase}${route}`;
}

export class AdministracaoApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "AdministracaoApiError";
    this.status = status;
    this.data = data;
  }
}

const JSON_HEADERS: HeadersInit = {
  "Content-Type": "application/json",
};

async function extrairMensagemErro(
  res: Response,
  fallback: string,
): Promise<{ message: string; data: unknown }> {
  const data = await res.json().catch(() => ({}));
  const rawMessage = (data as { message?: string | string[] })?.message;
  if (Array.isArray(rawMessage) && rawMessage.length > 0) {
    return { message: rawMessage[0], data };
  }
  if (typeof rawMessage === "string" && rawMessage.trim()) {
    return { message: rawMessage, data };
  }
  return { message: fallback, data };
}

export const administracaoService = {
  /**
   * [RF026]: Lista municípios cadastrados (incluindo inativos quando solicitado pelo administrador).
   * @param incluirInativos - Quando true, envia `incluirInativos=true`.
   * @returns Lista de municípios ordenados por nome.
   */
  async listarMunicipios(incluirInativos = false): Promise<MunicipioDto[]> {
    const query = incluirInativos ? "?incluirInativos=true" : "";
    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.MUNICIPIOS)}${query}`,
        {
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao carregar municípios.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026]: Cadastra um novo município ativo.
   * @param dados - Nome, UF e código IBGE.
   * @returns Município criado.
   */
  async criarMunicipio(dados: CriarMunicipioDto): Promise<MunicipioDto> {
    let res: Response;
    try {
      res = await fetch(buildUrl(API_ROUTES.ADMINISTRACAO.MUNICIPIOS), {
        method: "POST",
        credentials: "include",
        headers: JSON_HEADERS,
        body: JSON.stringify(dados),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao cadastrar município.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026]: Atualiza os dados de um município existente.
   * @param id - UUID do município.
   * @param dados - Campos atualizados.
   * @returns Município atualizado.
   */
  async atualizarMunicipio(
    id: string,
    dados: AtualizarMunicipioDto,
  ): Promise<MunicipioDto> {
    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.MUNICIPIOS)}/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(dados),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao atualizar município.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026 / Soft Delete]: Ativa ou inativa um município.
   * @param id - UUID do município.
   * @param dados - Novo status lógico (`ativo`).
   * @returns Município atualizado.
   */
  async alterarStatusMunicipio(
    id: string,
    dados: AlterarStatusMunicipioDto,
  ): Promise<MunicipioDto> {
    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.MUNICIPIOS)}/${encodeURIComponent(id)}/status`,
        {
          method: "PATCH",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(dados),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao alterar status do município.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026]: Lista UBSs vinculadas a um município.
   * @param municipioId - UUID do município.
   * @param incluirInativos - Quando true, inclui UBSs inativas.
   * @returns Lista de UBSs ordenadas por nome.
   */
  async listarUnidadesSaude(
    municipioId: string,
    incluirInativos = false,
  ): Promise<UnidadeSaudeDto[]> {
    if (!municipioId) return [];
    const params = new URLSearchParams({ municipioId });
    if (incluirInativos) {
      params.set("incluirInativos", "true");
    }

    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.UNIDADES)}?${params.toString()}`,
        {
          credentials: "include",
          headers: JSON_HEADERS,
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao carregar unidades de saúde.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026]: Cadastra uma nova Unidade Básica de Saúde.
   * @param dados - Dados da UBS.
   * @returns UBS criada.
   */
  async criarUnidadeSaude(
    dados: CriarUnidadeSaudeDto,
  ): Promise<UnidadeSaudeDto> {
    let res: Response;
    try {
      res = await fetch(buildUrl(API_ROUTES.ADMINISTRACAO.UNIDADES), {
        method: "POST",
        credentials: "include",
        headers: JSON_HEADERS,
        body: JSON.stringify(dados),
      });
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao cadastrar unidade de saúde.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026]: Atualiza os dados de uma UBS existente.
   * @param id - UUID da UBS.
   * @param dados - Campos atualizados.
   * @returns UBS atualizada.
   */
  async atualizarUnidadeSaude(
    id: string,
    dados: AtualizarUnidadeSaudeDto,
  ): Promise<UnidadeSaudeDto> {
    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.UNIDADES)}/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(dados),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao atualizar unidade de saúde.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },

  /**
   * [RF026 / Soft Delete]: Ativa ou inativa uma UBS.
   * @param id - UUID da UBS.
   * @param dados - Novo status lógico (`ativo`).
   * @returns UBS atualizada.
   */
  async alterarStatusUnidadeSaude(
    id: string,
    dados: AlterarStatusUnidadeSaudeDto,
  ): Promise<UnidadeSaudeDto> {
    let res: Response;
    try {
      res = await fetch(
        `${buildUrl(API_ROUTES.ADMINISTRACAO.UNIDADES)}/${encodeURIComponent(id)}/status`,
        {
          method: "PATCH",
          credentials: "include",
          headers: JSON_HEADERS,
          body: JSON.stringify(dados),
        },
      );
      res = inspectSessionExpiresHeader(res);
    } catch {
      throw new AdministracaoApiError(
        "Não foi possível conectar ao servidor. Verifique sua conexão.",
        0,
      );
    }

    if (!res.ok) {
      const { message, data } = await extrairMensagemErro(
        res,
        "Erro ao alterar status da unidade de saúde.",
      );
      throw new AdministracaoApiError(message, res.status, data);
    }

    return res.json();
  },
};
