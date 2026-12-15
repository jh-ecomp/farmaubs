import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AcessoModule } from "../acesso/acesso.module";
import {
  AUDIT_REPOSITORY_PORT,
  type AuditRepositoryPort,
} from "../acesso/domain/ports/audit.repository.port";
import { ParametrosAlertasController } from "./api/controllers/parametros-alertas.controller";
import { AtualizarParametrosOperacionaisUseCase } from "./application/use-cases/atualizar-parametros-operacionais.use-case";
import { ObterParametrosOperacionaisUseCase } from "./application/use-cases/obter-parametros-operacionais.use-case";
import {
  REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
  type RepositorioParametrosOperacionaisPort,
} from "./domain/ports/parametros-operacionais.repository.port";
import {
  RECALCULO_ALERTAS_PORT,
  type RecalculoAlertasPort,
} from "./domain/ports/recalculo-alertas.port";
import { ParametrosOperacionaisPgRepository } from "./infrastructure/adapters/parametros-operacionais-pg.repository";
import { RecalculoAlertasProvisorioAdapter } from "./infrastructure/adapters/recalculo-alertas-provisorio.adapter";
import { AlertaEstoqueEntity } from "./infrastructure/persistence/entities/alerta-estoque.entity";
import { OutboxEventEntity } from "./infrastructure/persistence/entities/outbox-event.entity";
import { ParametroOperacionalUbsEntity } from "./infrastructure/persistence/entities/parametro-operacional-ubs.entity";

/**
 * [RF026 / RF027 / RF028]: Módulo de alertas e parâmetros operacionais da UBS. Instancia os casos de uso
 * puros via useFactory, ligando-os aos adaptadores PG pelas portas. O recálculo usa o adaptador provisório
 * até a AL-03; a auditoria vem do AcessoModule.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ParametroOperacionalUbsEntity,
      AlertaEstoqueEntity,
      OutboxEventEntity,
    ]),
    AcessoModule,
  ],
  controllers: [ParametrosAlertasController],
  providers: [
    ParametrosOperacionaisPgRepository,
    {
      provide: REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
      useExisting: ParametrosOperacionaisPgRepository,
    },
    RecalculoAlertasProvisorioAdapter,
    {
      provide: RECALCULO_ALERTAS_PORT,
      useExisting: RecalculoAlertasProvisorioAdapter,
    },
    {
      provide: ObterParametrosOperacionaisUseCase,
      useFactory: (repo: RepositorioParametrosOperacionaisPort) =>
        new ObterParametrosOperacionaisUseCase(repo),
      inject: [REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT],
    },
    {
      provide: AtualizarParametrosOperacionaisUseCase,
      useFactory: (
        repo: RepositorioParametrosOperacionaisPort,
        auditoria: AuditRepositoryPort,
        recalculo: RecalculoAlertasPort,
      ) =>
        new AtualizarParametrosOperacionaisUseCase(repo, auditoria, recalculo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        AUDIT_REPOSITORY_PORT,
        RECALCULO_ALERTAS_PORT,
      ],
    },
  ],
})
export class AlertasModule {}
