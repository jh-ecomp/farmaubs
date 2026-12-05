export const SERVICO_EMAIL_PORT = Symbol('SERVICO_EMAIL_PORT');
export const EMAIL_SERVICE_PORT = SERVICO_EMAIL_PORT;

export interface DestinatarioEmail {
  nome: string;
  email: string;
}

export interface EnviarEmailParams {
  destinatarios: DestinatarioEmail[];
  assunto: string;
  corpoTexto: string;
  corpoHtml?: string;
  referenciaId?: string;
}

export interface ServicoEmailPort {
  enviarConfirmacaoCadastro(email: string, nomeCompleto: string): Promise<void>;
  enviarEmail(params: EnviarEmailParams): Promise<void>;
}

export type EmailServicePort = ServicoEmailPort;
