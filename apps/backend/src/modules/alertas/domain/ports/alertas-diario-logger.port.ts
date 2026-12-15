export const ALERTAS_DIARIO_LOGGER_PORT = Symbol("ALERTAS_DIARIO_LOGGER_PORT");

/**
 * [RF022 / RF023]: Porta opcional de logging estruturado para o job diário de alertas.
 */
export interface AlertasDiarioLoggerPort {
  log?(message: string): void;
  error(message: string, trace?: string): void;
}
