import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { MunicipioEntity } from "../../../../administracao/infrastructure/persistence/entities/municipio.entity";
import { UnidadeSaudeEntity } from "../../../../administracao/infrastructure/persistence/entities/unidade-saude.entity";

export type StatusOutboxEvent =
  "PENDENTE" | "PROCESSANDO" | "PROCESSADO" | "FALHA";
export type CanalOutboxEvent = "EMAIL";

/**
 * [ADR-004 / RF022 / RF023 / NF015]: Evento da fila Transactional Outbox, gravado na mesma
 * transação da operação de domínio e consumido por worker assíncrono idempotente.
 * Histórico preservado: sem DELETE, apenas transição de status.
 */
@Entity("outbox_events")
@Index("uq_outbox_idempotency_key", ["idempotency_key"], { unique: true })
@Index("idx_outbox_aggregate", ["aggregate_type", "aggregate_id"])
export class OutboxEventEntity {
  @PrimaryColumn("uuid", { default: () => "gen_random_uuid()" })
  id: string;

  @Column({ type: "uuid", nullable: false })
  municipio_id: string;

  @ManyToOne(() => MunicipioEntity, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "municipio_id" })
  municipio?: MunicipioEntity;

  @Column({ type: "uuid", nullable: false })
  ubs_id: string;

  @ManyToOne(() => UnidadeSaudeEntity, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "ubs_id" })
  unidadeSaude?: UnidadeSaudeEntity;

  @Column({ type: "varchar", length: 60, nullable: false })
  aggregate_type: string;

  @Column({ type: "uuid", nullable: false })
  aggregate_id: string;

  @Column({ type: "varchar", length: 80, nullable: false })
  event_type: string;

  @Column({ type: "varchar", length: 20, default: "EMAIL", nullable: false })
  canal: CanalOutboxEvent;

  @Column({ type: "varchar", length: 160, nullable: false })
  idempotency_key: string;

  @Column({ type: "jsonb", nullable: false })
  payload: Record<string, unknown>;

  @Column({ type: "varchar", length: 12, default: "PENDENTE", nullable: false })
  status: StatusOutboxEvent;

  @Column({ type: "smallint", default: 0, nullable: false })
  tentativas: number;

  @Column({ type: "timestamptz", default: () => "now()", nullable: false })
  proxima_tentativa_em: Date;

  @Column({ type: "text", nullable: true })
  erro_mensagem: string | null;

  @Column({ type: "timestamptz", nullable: true })
  processed_at: Date | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "now()" })
  created_at: Date;
}
