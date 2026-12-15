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

/**
 * [RF027 / RF022 / RF023 / NF015]: Parâmetros operacionais da UBS (limiares de alerta,
 * lead time CAF e preferências de e-mail), relação 1:1 com unidades_saude.
 * Sem DELETE: alterações via UPDATE com atualizado_por_id.
 */
@Entity("parametros_operacionais_ubs")
@Index("uq_parametros_operacionais_ubs_ubs", ["ubs_id"], { unique: true })
export class ParametroOperacionalUbsEntity {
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

  @Column({ type: "integer", default: 90, nullable: false })
  limiar_vencimento_dias: number;

  @Column({ type: "integer", default: 7, nullable: false })
  estoque_seguranca_dias: number;

  @Column({ type: "integer", default: 15, nullable: false })
  caf_lead_time_days: number;

  @Column({ type: "integer", default: 90, nullable: false })
  janela_consumo_dias: number;

  @Column({ type: "boolean", default: true, nullable: false })
  notificar_email_vencimento: boolean;

  @Column({ type: "boolean", default: true, nullable: false })
  notificar_email_ruptura: boolean;

  @Column({ type: "uuid", nullable: true })
  atualizado_por_id: string | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "now()" })
  created_at: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "now()" })
  updated_at: Date;
}
