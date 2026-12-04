import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { MunicipioEntity } from "../../../../administracao/infrastructure/persistence/entities/municipio.entity";
import { UnidadeSaudeEntity } from "../../../../administracao/infrastructure/persistence/entities/unidade-saude.entity";
import { ProdutoEntity } from "../../../../recebimento/infrastructure/persistence/entities/produto.entity";
import { LoteEntity } from "../../../../recebimento/infrastructure/persistence/entities/lote.entity";

export type TipoAlertaEstoque =
  "VENCIMENTO_PROXIMO" | "VENCIDO" | "RISCO_RUPTURA" | "ESTOQUE_ZERADO";
export type SeveridadeAlertaEstoque = "ATENCAO" | "CRITICO";
export type StatusAlertaEstoque = "ATIVO" | "LIDO" | "RESOLVIDO";

/**
 * [RF022 / RF023 / NF015]: Ocorrência de alerta de vencimento próximo ou risco de ruptura por UBS.
 * Ciclo de vida ATIVO -> LIDO -> RESOLVIDO (soft delete, sem DELETE). O índice único parcial
 * idx_alerta_unico_nao_resolvido (expressão COALESCE) existe apenas na migration.
 */
@Entity("alertas_estoque")
@Index("idx_alertas_ubs_status_severidade", [
  "ubs_id",
  "status",
  "severidade",
  "created_at",
])
export class AlertaEstoqueEntity {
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

  @Column({ type: "uuid", nullable: false })
  produto_id: string;

  @ManyToOne(() => ProdutoEntity, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "produto_id" })
  produto?: ProdutoEntity;

  @Column({ type: "uuid", nullable: true })
  lote_id: string | null;

  @ManyToOne(() => LoteEntity, { onDelete: "RESTRICT", nullable: true })
  @JoinColumn({ name: "lote_id" })
  lote?: LoteEntity | null;

  @Column({ type: "varchar", length: 30, nullable: false })
  tipo_alerta: TipoAlertaEstoque;

  @Column({ type: "varchar", length: 10, nullable: false })
  severidade: SeveridadeAlertaEstoque;

  @Column({ type: "varchar", length: 10, default: "ATIVO", nullable: false })
  status: StatusAlertaEstoque;

  @Column({ type: "varchar", length: 180, nullable: false })
  titulo: string;

  @Column({ type: "text", nullable: false })
  descricao: string;

  @Column({ type: "integer", nullable: false })
  saldo_atual: number;

  /** numeric(10,4) é devolvido como string pelo driver pg. */
  @Column({ type: "numeric", precision: 10, scale: 4, nullable: true })
  consumo_medio_diario: string | null;

  @Column({ type: "integer", nullable: true })
  cobertura_dias: number | null;

  @Column({ type: "integer", nullable: true })
  dias_para_vencer: number | null;

  @Column({ type: "date", nullable: true })
  data_validade: string | null;

  @Column({ type: "uuid", nullable: true })
  lido_por_id: string | null;

  @Column({ type: "timestamptz", nullable: true })
  lido_em: Date | null;

  @Column({ type: "timestamptz", nullable: true })
  resolvido_em: Date | null;

  @Column({ type: "varchar", length: 120, nullable: true })
  motivo_resolucao: string | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "now()" })
  created_at: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "now()" })
  updated_at: Date;
}
