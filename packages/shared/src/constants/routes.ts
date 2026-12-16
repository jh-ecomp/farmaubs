export const API_ROUTES = {
  BASE_PREFIX: "/api/v1",
  HEALTH: "/api/v1/health",
  ACESSO: {
    LOGIN: "/api/v1/acesso/login",
    ME: "/api/v1/acesso/me",
    RENOVAR: "/api/v1/acesso/renovar",
    LOGOUT: "/api/v1/acesso/logout",
  },
  ADMINISTRACAO: {
    MUNICIPIOS: "/api/v1/administracao/municipios",
    UNIDADES: "/api/v1/administracao/unidades-saude",
    USUARIOS: "/api/v1/administracao/usuarios",
  },
  INVENTARIO: {
    CICLOS: "/api/v1/inventario/ciclos",
    CICLO_ATIVO: "/api/v1/inventario/ciclos/ativo",
  },
  ALERTAS: {
    LISTAR: "/api/v1/alertas",
    RESUMO: "/api/v1/alertas/resumo",
    REAVALIAR: "/api/v1/alertas/reavaliar",
    MARCAR_TODOS_LIDOS: "/api/v1/alertas/marcar-todos-lidos",
    PARAMETROS: "/api/v1/alertas/parametros",
  },
} as const;

export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
} as const;
