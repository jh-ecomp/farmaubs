import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type {
  DestinatarioAlertaEmail,
  PayloadEventoAlertaOutbox,
} from "@farmaubs/shared";
import { DataSource, QueryRunner } from "typeorm";
import type {
  EventoOutboxAlerta,
  OutboxAlertasRepositoryPort,
  PreferenciasEmailUbs,
  RegistrarFalhaOutboxParams,
  StatusEventoOutbox,
} from "../../domain/ports/outbox-alertas.repository.port";

interface OutboxRow {
  id: string;
  municipio_id: string;
  ubs_id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  canal: string;
  idempotency_key: string;
  payload: PayloadEventoAlertaOutbox;
  status: StatusEventoOutbox;
  tentativas: number;
  proxima_tentativa_em: Date | string;
  erro_mensagem: string | null;
  processed_at: Date | string | null;
  created_at: Date | string;
}

interface PreferenciasRow {
  notificar_email_vencimento: boolean;
  notificar_email_ruptura: boolean;
}

interface DestinatarioRow {
  nome: string;
  email: string;
}

interface BooleanResultRow {
  ok: boolean;
}

/**
 * [AL-04 / ADR-004 / ADR-016]: Adaptador PostgreSQL do outbox de alertas.
 * Opera via funções SECURITY DEFINER em transações curtas sem reter locks durante envio de e-mail.
 */
@Injectable()
export class OutboxAlertasPgRepository implements OutboxAlertasRepositoryPort {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * [AL-04 / ADR-004]: Reserva lote de eventos elegíveis com SKIP LOCKED em transação curta e commita antes do retorno.
   * @param limite - Quantidade máxima de eventos no lote.
   * @param agora - Instante atual de referência.
   * @param leaseSegundos - Duração da reserva em segundos.
   * @returns Eventos reservados já marcados como PROCESSANDO.
   */
  async reservarEventosPendentes(
    limite: number,
    agora: Date,
    leaseSegundos: number,
  ): Promise<EventoOutboxAlerta[]> {
    const qr: QueryRunner = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const rows = (await qr.query(
        `SELECT * FROM public.outbox_reservar_eventos_pendentes($1::int, $2::timestamptz, $3::int)`,
        [limite, agora, leaseSegundos],
      )) as OutboxRow[];
      await qr.commitTransaction();
      return rows.map((row) => this.mapearEvento(row));
    } catch (error) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await qr.release();
    }
  }

  /**
   * [AL-04 / RF027]: Consulta flags de notificação por e-mail da UBS via função SECURITY DEFINER.
   * @param ubsId - UUID da unidade de saúde.
   * @returns Flags configuradas ou null se ausente.
   */
  async lerPreferenciasEmailUbs(
    ubsId: string,
  ): Promise<PreferenciasEmailUbs | null> {
    const rows = (await this.dataSource.query(
      `SELECT notificar_email_vencimento, notificar_email_ruptura
         FROM public.outbox_ler_preferencias_email_ubs($1::uuid)`,
      [ubsId],
    )) as PreferenciasRow[];
    const row = rows[0];
    if (!row) return null;
    return {
      notificarEmailVencimento: Boolean(row.notificar_email_vencimento),
      notificarEmailRuptura: Boolean(row.notificar_email_ruptura),
    };
  }

  /**
   * [AL-04 / RF022 / RF023]: Busca farmacêuticos responsáveis ativos vinculados à UBS via função SECURITY DEFINER.
   * @param ubsId - UUID da unidade de saúde do evento.
   * @returns Lista de destinatários com nome e e-mail.
   */
  async buscarDestinatariosAlerta(
    ubsId: string,
  ): Promise<DestinatarioAlertaEmail[]> {
    const rows = (await this.dataSource.query(
      `SELECT nome, email
         FROM public.outbox_buscar_destinatarios_alerta($1::uuid)`,
      [ubsId],
    )) as DestinatarioRow[];
    return rows.map((row) => ({
      nome: row.nome,
      email: row.email,
    }));
  }

  /**
   * [AL-04 / ADR-004]: Conclui evento outbox como PROCESSADO em transação própria.
   * @param eventoId - UUID do evento outbox.
   * @param processedAt - Instante da conclusão.
   * @param erroMensagem - Motivo opcional (ex.: 'SEM_DESTINATARIO').
   * @returns Verdadeiro quando o evento foi atualizado.
   */
  async marcarProcessado(
    eventoId: string,
    processedAt: Date,
    erroMensagem: string | null = null,
  ): Promise<boolean> {
    const rows = (await this.dataSource.query(
      `SELECT public.outbox_concluir_evento($1::uuid, $2::timestamptz, $3::text) AS ok`,
      [eventoId, processedAt, erroMensagem],
    )) as BooleanResultRow[];
    return Boolean(rows[0]?.ok);
  }

  /**
   * [AL-04 / ADR-004]: Atualiza tentativa/backoff ou marca FALHA definitiva em transação própria.
   * @param params - Parâmetros de retentativa calculados pelo caso de uso.
   * @returns Verdadeiro quando o evento foi atualizado.
   */
  async registrarFalha(params: RegistrarFalhaOutboxParams): Promise<boolean> {
    const rows = (await this.dataSource.query(
      `SELECT public.outbox_agendar_retentativa(
         $1::uuid,
         $2::smallint,
         $3::varchar,
         $4::timestamptz,
         $5::text
       ) AS ok`,
      [
        params.eventoId,
        params.tentativas,
        params.status,
        params.proximaTentativaEm,
        params.erroMensagem,
      ],
    )) as BooleanResultRow[];
    return Boolean(rows[0]?.ok);
  }

  /**
   * [AL-04]: Converte uma linha SQL de `outbox_events` para o modelo de domínio do evento.
   * @param row - Registro retornado pela função `outbox_reservar_eventos_pendentes`.
   * @returns Evento outbox tipado com datas convertidas para `Date`.
   */
  private mapearEvento(row: OutboxRow): EventoOutboxAlerta {
    return {
      id: row.id,
      municipioId: row.municipio_id,
      ubsId: row.ubs_id,
      aggregateType: row.aggregate_type,
      aggregateId: row.aggregate_id,
      eventType: row.event_type,
      canal: row.canal,
      idempotencyKey: row.idempotency_key,
      payload: row.payload,
      status: row.status,
      tentativas: Number(row.tentativas),
      proximaTentativaEm: new Date(row.proxima_tentativa_em),
      erroMensagem: row.erro_mensagem,
      processedAt: row.processed_at ? new Date(row.processed_at) : null,
      createdAt: new Date(row.created_at),
    };
  }
}
