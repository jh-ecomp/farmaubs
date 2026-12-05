import type { NotificacaoAlertaEmailDto } from "@farmaubs/shared";

export const NOTIFICADOR_EMAIL_ALERTA_PORT = Symbol(
  "NOTIFICADOR_EMAIL_ALERTA_PORT",
);

/**
 * [AL-04 / RF022 / RF023 / ADR-033]: Porta agnóstica para disparo de notificação
 * de alerta sanitário por e-mail aos farmacêuticos responsáveis da UBS.
 */
export interface NotificadorEmailAlertaPort {
  /**
   * [RF022 / RF023]: Envia a notificação formatada aos destinatários informados.
   * @param dto - Destinatários, assunto e corpos em texto plano e HTML.
   * @param referenciaEventoId - Identificador do evento outbox para rastreabilidade em logs sem PII.
   * @returns Promise resolvida quando o provedor aceitar o envio.
   */
  enviarNotificacaoAlerta(
    dto: NotificacaoAlertaEmailDto,
    referenciaEventoId?: string,
  ): Promise<void>;
}
