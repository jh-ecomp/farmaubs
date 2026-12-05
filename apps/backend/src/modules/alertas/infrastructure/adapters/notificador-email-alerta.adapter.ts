import { Inject, Injectable } from "@nestjs/common";
import type { NotificacaoAlertaEmailDto } from "@farmaubs/shared";
import {
  SERVICO_EMAIL_PORT,
  type ServicoEmailPort,
} from "../../../acesso/domain/ports/email-service.port";
import type { NotificadorEmailAlertaPort } from "../../domain/ports/notificador-email-alerta.port";

/**
 * [AL-04 / RF022 / RF023 / ADR-033]: Adaptador de notificação de alertas por e-mail
 * que reutiliza o provedor configurado em SERVICO_EMAIL_PORT (módulo Acesso).
 */
@Injectable()
export class NotificadorEmailAlertaAdapter
  implements NotificadorEmailAlertaPort
{
  constructor(
    @Inject(SERVICO_EMAIL_PORT)
    private readonly servicoEmail: ServicoEmailPort,
  ) {}

  /**
   * [AL-04]: Delega o disparo do e-mail de alerta sanitário ao serviço transacional de e-mail.
   * @param dto - Destinatários, assunto e corpos em texto plano e HTML.
   * @param referenciaEventoId - Identificador do evento outbox para log sem PII.
   * @returns Promise resolvida após confirmação do provedor.
   */
  async enviarNotificacaoAlerta(
    dto: NotificacaoAlertaEmailDto,
    referenciaEventoId?: string,
  ): Promise<void> {
    await this.servicoEmail.enviarEmail({
      destinatarios: dto.destinatarios,
      assunto: dto.assunto,
      corpoTexto: dto.corpoTexto,
      corpoHtml: dto.corpoHtml,
      referenciaId: referenciaEventoId,
    });
  }
}
