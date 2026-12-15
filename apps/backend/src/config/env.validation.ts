import { z } from "zod";

const PRODUCTION_REQUIRED_KEYS = [
  "DB_HOST",
  "DB_USER",
  "DB_PASSWORD",
  "POSTGRES_DB",
  "CORS_ORIGIN",
] as const;

const optionalPositiveIntString = (field: string) =>
  z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, { message: `${field} deve ser um inteiro positivo` })
    .optional()
    .or(z.literal("").transform(() => undefined));

const envValidationSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .optional()
      .default("development"),
    API_PORT: optionalPositiveIntString("API_PORT"),
    DB_PORT: optionalPositiveIntString("DB_PORT"),
    DB_POOL_MAX: optionalPositiveIntString("DB_POOL_MAX"),
    DB_HOST: z.string().optional(),
    DB_USER: z.string().optional(),
    DB_PASSWORD: z.string().optional(),
    POSTGRES_DB: z.string().optional(),
    CORS_ORIGIN: z.string().optional(),
    SWAGGER_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    THROTTLER_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    EMAIL_PROVIDER: z
      .enum(["console", "resend"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    RESEND_API_KEY: z.string().optional(),
    SMTP_FROM: z.string().optional(),
    MAINTENANCE_JOBS_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    ALERTAS_DAILY_JOB_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    OUTBOX_WORKER_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    OUTBOX_POLL_INTERVAL_MS: optionalPositiveIntString(
      "OUTBOX_POLL_INTERVAL_MS",
    ),
    FRONTEND_URL: z.string().optional(),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .optional()
      .or(z.literal("").transform(() => undefined)),
    SENTRY_DSN: z.string().optional(),
    APP_ENV: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.EMAIL_PROVIDER === "resend") {
      if (!data.RESEND_API_KEY || data.RESEND_API_KEY.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["RESEND_API_KEY"],
          message:
            "RESEND_API_KEY é obrigatória quando EMAIL_PROVIDER=resend",
        });
      }
    }

    if (data.NODE_ENV !== "production") return;

    for (const key of PRODUCTION_REQUIRED_KEYS) {
      const value = data[key];
      if (typeof value !== "string" || value.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `Variável obrigatória ausente ou vazia em produção: ${key}`,
        });
      }
    }
  });

/**
 * [NF004 / NF009 / ADR-027 / RL-01]: Valida de forma fail-fast as variáveis de ambiente no boot da API.
 * Em produção, bloqueia a inicialização caso variáveis críticas de banco ou CORS estejam ausentes/vazias.
 * @param config - Dicionário bruto de variáveis carregadas pelo ConfigModule.
 * @returns Dicionário validado preservando as demais chaves do ambiente.
 * @throws {Error} Caso alguma variável obrigatória ou formato numérico seja inválido.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const result = envValidationSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Falha na validação de variáveis de ambiente — ${details}`);
  }

  return {
    ...config,
    ...Object.fromEntries(
      Object.entries(result.data).filter(([, value]) => value !== undefined),
    ),
  };
}

/**
 * [NF009 / RL-01]: Determina se o rate limiting (@nestjs/throttler) deve atuar no ambiente atual.
 * Ativo por padrão fora de NODE_ENV=test, podendo ser forçado via THROTTLER_ENABLED=true|false.
 * @param env - Variáveis de ambiente em execução.
 * @returns Verdadeiro quando o throttler deve limitar requisições.
 */
export function isThrottlerEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.THROTTLER_ENABLED === "true") return true;
  if (env.THROTTLER_ENABLED === "false") return false;
  return env.NODE_ENV !== "test";
}

/**
 * [RF022 / RF023]: Determina se o job diário de avaliação de alertas deve agendar à meia-noite.
 * Desabilitado por padrão em NODE_ENV=test e habilitado em development e production,
 * podendo ser forçado via ALERTAS_DAILY_JOB_ENABLED=true|false.
 * @param env - Variáveis de ambiente em execução.
 * @returns Verdadeiro quando o job diário deve rodar automaticamente.
 */
export function isAlertasDailyJobEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.ALERTAS_DAILY_JOB_ENABLED === "true") return true;
  if (env.ALERTAS_DAILY_JOB_ENABLED === "false") return false;
  return env.NODE_ENV !== "test";
}

/**
 * [AL-04 / RF022 / RF023 / ADR-004]: Determina se o worker in-process do outbox de alertas deve iniciar.
 * Desabilitado por padrão em NODE_ENV=test e habilitado em development e production,
 * podendo ser forçado via OUTBOX_WORKER_ENABLED=true|false.
 * @param env - Variáveis de ambiente em execução.
 * @returns Verdadeiro quando o worker deve drenar o outbox periodicamente.
 */
export function isOutboxWorkerEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.OUTBOX_WORKER_ENABLED === "true") return true;
  if (env.OUTBOX_WORKER_ENABLED === "false") return false;
  return env.NODE_ENV !== "test";
}
