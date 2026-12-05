import type {
  DestinatarioAlertaEmail,
  PayloadEventoAlertaOutbox,
} from "@farmaubs/shared";

export const OUTBOX_ALERTAS_REPOSITORY_PORT = Symbol(
  "OUTBOX_ALERTAS_REPOSITORY_PORT",
);

export type StatusEventoOutbox =
  | "PENDENTE"
  | "PROCESSANDO"
  | "PROCESSADO"
  | "FALHA";

export interface EventoOutboxAlerta {
  id: string;
  municipioId: string;
  ubsId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  canal: string;
  idempotencyKey: string;
  payload: PayloadEventoAlertaOutbox;
  status: StatusEventoOutbox;
  tentativas: number;
  proximaTentativaEm: Date;
  erroMensagem: string | null;
  processedAt: Date | null;
  createdAt: Date;
}

export interface PreferenciasEmailUbs {
  notificarEmailVencimento: boolean;
  notificarEmailRuptura: boolean;
}

export interface RegistrarFalhaOutboxParams {
  eventoId: string;
  tentativas: number;
  status: "PENDENTE" | "FALHA";
  proximaTentativaEm: Date;
  erroMensagem: string;
}

/**
 * [AL-04 / RF022 / RF023 / RF027 / ADR-004]: Porta de acesso à fila Transactional Outbox,
 * preferências de notificação da UBS e destinatários qualificados para envio de alertas.
 */
export interface OutboxAlertasRepositoryPort {
  /**
   * [ADR-004]: Reserva lote de eventos elegíveis (PENDENTE vencido ou PROCESSANDO com lease expirado)
   * usando SELECT ... FOR UPDATE SKIP LOCKED em transação curta e grava expiração do lease.
   * @param limite - Quantidade máxima de eventos reservados por ciclo.
   * @param agora - Instante atual de referência.
   * @param leaseSegundos - Duração da reserva em segundos antes de voltar a ficar elegível.
   * @returns Lista de eventos já marcados como PROCESSANDO.
   */
  reservarEventosPendentes(
    limite: number,
    agora: Date,
    leaseSegundos: number,
  ): Promise<EventoOutboxAlerta[]>;

  /**
   * [RF027]: Lê flags de notificação por e-mail da UBS.
   * @param ubsId - UUID da unidade de saúde.
   * @returns Flags configuradas ou null se não houver registro.
   */
  lerPreferenciasEmailUbs(ubsId: string): Promise<PreferenciasEmailUbs | null>;

  /**
   * [RF022 / RF023]: Lista usuários ativos vinculados à UBS com perfil FARMACEUTICO_RESPONSAVEL.
   * @param ubsId - UUID da unidade de saúde do evento.
   * @returns Lista de destinatários com nome e e-mail.
   */
  buscarDestinatariosAlerta(ubsId: string): Promise<DestinatarioAlertaEmail[]>;

  /**
   * [ADR-004]: Marca o evento como PROCESSADO após envio ou descarte determinístico.
   * @param eventoId - UUID do evento outbox.
   * @param processedAt - Instante da conclusão.
   * @param erroMensagem - Motivo opcional (ex.: 'SEM_DESTINATARIO').
   * @returns Verdadeiro quando o registro foi atualizado.
   */
  marcarProcessado(
    eventoId: string,
    processedAt: Date,
    erroMensagem?: string | null,
  ): Promise<boolean>;

  /**
   * [ADR-004]: Registra falha de entrega e agenda nova tentativa ou encerra como FALHA.
   * @param params - Novo contador de tentativas, status, próxima tentativa e mensagem de erro.
   * @returns Verdadeiro quando o registro foi atualizado.
   */
  registrarFalha(params: RegistrarFalhaOutboxParams): Promise<boolean>;
}
