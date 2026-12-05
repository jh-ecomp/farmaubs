import { MigrationInterface, QueryRunner } from "typeorm";

const FUNCOES_OUTBOX = [
  "public.outbox_reservar_eventos_pendentes(integer, timestamptz, integer)",
  "public.outbox_concluir_evento(uuid, timestamptz, text)",
  "public.outbox_agendar_retentativa(uuid, smallint, character varying, timestamptz, text)",
  "public.outbox_ler_preferencias_email_ubs(uuid)",
  "public.outbox_buscar_destinatarios_alerta(uuid)",
] as const;

/**
 * [AL-04 / RF022 / RF023 / RF027 / NF015 / ADR-004 / ADR-016]:
 * Cria funções SQL SECURITY DEFINER estreitas para o worker de outbox operar
 * sem GUCs de requisição HTTP, respeitando FORCE ROW LEVEL SECURITY para queries
 * diretas de farmaubs_app e restringindo EXECUTE exclusivamente a farmaubs_app.
 */
export class CreateOutboxWorkerFunctions1793300000000
  implements MigrationInterface
{
  name = "CreateOutboxWorkerFunctions1793300000000";

  /**
   * [AL-04 / ADR-004]: Cria índice de lease expirado e funções SECURITY DEFINER do worker.
   * @param queryRunner - Executor de queries dentro da transação da migration.
   * @returns Promise resolvida quando índice, funções e permissões forem aplicados.
   * @throws {QueryFailedError} Se outbox_events, parametros_operacionais_ubs, users, user_units ou perfis não existirem.
   */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_outbox_processando_expirados
        ON public.outbox_events (proxima_tentativa_em ASC)
        WHERE status = 'PROCESSANDO'
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION public.outbox_reservar_eventos_pendentes(
        p_limite integer,
        p_agora timestamptz,
        p_lease_segundos integer
      )
      RETURNS TABLE (
        id uuid,
        municipio_id uuid,
        ubs_id uuid,
        aggregate_type character varying,
        aggregate_id uuid,
        event_type character varying,
        canal character varying,
        idempotency_key character varying,
        payload jsonb,
        status character varying,
        tentativas smallint,
        proxima_tentativa_em timestamptz,
        erro_mensagem text,
        processed_at timestamptz,
        created_at timestamptz
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $$
      BEGIN
        IF p_limite IS NULL OR p_limite < 1 OR p_limite > 500 THEN
          RAISE EXCEPTION 'p_limite deve estar entre 1 e 500';
        END IF;
        IF p_agora IS NULL THEN
          RAISE EXCEPTION 'p_agora é obrigatório';
        END IF;
        IF p_lease_segundos IS NULL OR p_lease_segundos < 1 THEN
          RAISE EXCEPTION 'p_lease_segundos deve ser >= 1';
        END IF;

        RETURN QUERY
        WITH selecionados AS (
          SELECT o.id
            FROM public.outbox_events o
           WHERE (
             (o.status = 'PENDENTE' AND o.proxima_tentativa_em <= p_agora)
             OR (o.status = 'PROCESSANDO' AND o.proxima_tentativa_em <= p_agora)
           )
             AND o.tentativas < 5
           ORDER BY o.proxima_tentativa_em ASC, o.created_at ASC
           LIMIT p_limite
           FOR UPDATE SKIP LOCKED
        )
        UPDATE public.outbox_events o
           SET status = 'PROCESSANDO',
               proxima_tentativa_em = p_agora + make_interval(secs => p_lease_segundos)
          FROM selecionados s
         WHERE o.id = s.id
        RETURNING o.id, o.municipio_id, o.ubs_id, o.aggregate_type, o.aggregate_id,
                  o.event_type, o.canal, o.idempotency_key, o.payload, o.status,
                  o.tentativas, o.proxima_tentativa_em, o.erro_mensagem,
                  o.processed_at, o.created_at;
      END;
      $$
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION public.outbox_concluir_evento(
        p_evento_id uuid,
        p_processed_at timestamptz,
        p_erro_mensagem text DEFAULT NULL
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $$
      BEGIN
        IF p_evento_id IS NULL THEN
          RAISE EXCEPTION 'p_evento_id é obrigatório';
        END IF;
        IF p_processed_at IS NULL THEN
          RAISE EXCEPTION 'p_processed_at é obrigatório';
        END IF;

        UPDATE public.outbox_events
           SET status = 'PROCESSADO',
               processed_at = p_processed_at,
               erro_mensagem = p_erro_mensagem
         WHERE id = p_evento_id
           AND status IN ('PENDENTE', 'PROCESSANDO');

        RETURN FOUND;
      END;
      $$
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION public.outbox_agendar_retentativa(
        p_evento_id uuid,
        p_tentativas smallint,
        p_status character varying,
        p_proxima_tentativa_em timestamptz,
        p_erro_mensagem text
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $$
      BEGIN
        IF p_evento_id IS NULL THEN
          RAISE EXCEPTION 'p_evento_id é obrigatório';
        END IF;
        IF p_tentativas IS NULL OR p_tentativas < 1 THEN
          RAISE EXCEPTION 'p_tentativas deve ser >= 1';
        END IF;
        IF p_status NOT IN ('PENDENTE', 'FALHA') THEN
          RAISE EXCEPTION 'p_status inválido para retentativa';
        END IF;
        IF p_proxima_tentativa_em IS NULL THEN
          RAISE EXCEPTION 'p_proxima_tentativa_em é obrigatório';
        END IF;

        UPDATE public.outbox_events
           SET tentativas = p_tentativas,
               status = p_status,
               proxima_tentativa_em = p_proxima_tentativa_em,
               erro_mensagem = p_erro_mensagem
         WHERE id = p_evento_id
           AND status IN ('PENDENTE', 'PROCESSANDO');

        RETURN FOUND;
      END;
      $$
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION public.outbox_ler_preferencias_email_ubs(
        p_ubs_id uuid
      )
      RETURNS TABLE (
        notificar_email_vencimento boolean,
        notificar_email_ruptura boolean
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $$
      BEGIN
        IF p_ubs_id IS NULL THEN
          RAISE EXCEPTION 'p_ubs_id é obrigatório';
        END IF;

        RETURN QUERY
        SELECT p.notificar_email_vencimento, p.notificar_email_ruptura
          FROM public.parametros_operacionais_ubs p
         WHERE p.ubs_id = p_ubs_id
         LIMIT 1;
      END;
      $$
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION public.outbox_buscar_destinatarios_alerta(
        p_ubs_id uuid
      )
      RETURNS TABLE (
        nome character varying,
        email character varying
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $$
      BEGIN
        IF p_ubs_id IS NULL THEN
          RAISE EXCEPTION 'p_ubs_id é obrigatório';
        END IF;

        RETURN QUERY
        SELECT u.nome_completo AS nome, u.email
          FROM public.users u
          INNER JOIN public.user_units uu ON uu.usuario_id = u.id
          INNER JOIN public.perfis pf ON pf.id = u.perfil_id
         WHERE uu.unidade_id = p_ubs_id
           AND uu.ativo = true
           AND u.ativo = true
           AND pf.ativo = true
           AND pf.codigo = 'FARMACEUTICO_RESPONSAVEL'
         ORDER BY u.nome_completo ASC, u.email ASC;
      END;
      $$
    `);

    for (const fn of FUNCOES_OUTBOX) {
      await queryRunner.query(`REVOKE ALL ON FUNCTION ${fn} FROM PUBLIC`);
      await queryRunner.query(`GRANT EXECUTE ON FUNCTION ${fn} TO farmaubs_app`);
    }
  }

  /**
   * [AL-04]: Remove as funções SECURITY DEFINER e o índice de lease expirado.
   * @param queryRunner - Executor de queries dentro da transação da migration.
   * @returns Promise resolvida quando funções e índice forem removidos.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const fn of [...FUNCOES_OUTBOX].reverse()) {
      await queryRunner.query(`DROP FUNCTION IF EXISTS ${fn}`);
    }
    await queryRunner.query(
      `DROP INDEX IF EXISTS public.idx_outbox_processando_expirados`,
    );
  }
}
