import { Injectable, Logger } from '@nestjs/common';
import {
  EnviarEmailParams,
  ServicoEmailPort,
} from '../../domain/ports/email-service.port';

@Injectable()
export class ConsoleEmailServiceAdapter implements ServicoEmailPort {
  private readonly logger = new Logger(ConsoleEmailServiceAdapter.name);

  enviarConfirmacaoCadastro(
    email: string,
    nomeCompleto: string,
  ): Promise<void> {
    const nomeLimpo = nomeCompleto?.trim() ?? '';
    const emailLimpo = email?.trim().toLowerCase() ?? '';

    const mensagem = `[EMAIL SERVICE] Notificação de cadastro enviada com sucesso para: ${nomeLimpo} <${emailLimpo}>`;

    console.log(mensagem);
    this.logger.log(mensagem);

    return Promise.resolve();
  }

  /**
   * [AL-04 / RF022 / RF023]: Simula envio de e-mail transacional em ambiente local sem expor PII/corpo em log.
   * @param params - Destinatários, assunto, corpo e referência opcional para rastreabilidade.
   * @returns Promise resolvida imediatamente após registrar contagem e referência.
   */
  enviarEmail(params: EnviarEmailParams): Promise<void> {
    const ref = params.referenciaId ? `, referenciaId=${params.referenciaId}` : '';
    const mensagem = `[EMAIL SERVICE] E-mail transacional simulado (destinatarios=${params.destinatarios.length}${ref})`;

    this.logger.log(mensagem);

    return Promise.resolve();
  }
}

export type ConsoleServicoEmailAdapter = ConsoleEmailServiceAdapter;
