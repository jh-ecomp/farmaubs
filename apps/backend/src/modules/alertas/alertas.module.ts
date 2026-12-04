import { Logger, Module } from "@nestjs/common";
import { AcessoModule } from "../acesso/acesso.module";
import {
  AUDIT_REPOSITORY_PORT,
  type AuditRepositoryPort,
} from "../acesso/domain/ports/audit.repository.port";
import { AlertasController } from "./api/controllers/alertas.controller";
import { ParametrosAlertasController } from "./api/controllers/parametros-alertas.controller";
import { AtualizarParametrosOperacionaisUseCase } from "./application/use-cases/atualizar-parametros-operacionais.use-case";
import { AvaliarAlertasUbsUseCase } from "./application/use-cases/avaliar-alertas-ubs.use-case";
import { ListarAlertasUseCase } from "./application/use-cases/listar-alertas.use-case";
import { MarcarAlertaLidoUseCase } from "./application/use-cases/marcar-alerta-lido.use-case";
import { MarcarTodosAlertasLidosUseCase } from "./application/use-cases/marcar-todos-alertas-lidos.use-case";
import { ObterParametrosOperacionaisUseCase } from "./application/use-cases/obter-parametros-operacionais.use-case";
import { ObterResumoAlertasUseCase } from "./application/use-cases/obter-resumo-alertas.use-case";
import { ReavaliarAlertasUbsUseCase } from "./application/use-cases/reavaliar-alertas-ubs.use-case";
import {
  ALERTAS_DIARIO_LOGGER_PORT,
  type AlertasDiarioLoggerPort,
} from "./domain/ports/alertas-diario-logger.port";
import {
  REPOSITORIO_ALERTAS_ESTOQUE_PORT,
  type RepositorioAlertasEstoquePort,
} from "./domain/ports/alertas-estoque.repository.port";
import {
  REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
  type RepositorioParametrosOperacionaisPort,
} from "./domain/ports/parametros-operacionais.repository.port";
import {
  RECALCULO_ALERTAS_PORT,
  type RecalculoAlertasPort,
} from "./domain/ports/recalculo-alertas.port";
import { AlertasEstoquePgRepository } from "./infrastructure/adapters/alertas-estoque-pg.repository";
import { ParametrosOperacionaisPgRepository } from "./infrastructure/adapters/parametros-operacionais-pg.repository";
import { RecalculoAlertasRealAdapter } from "./infrastructure/adapters/recalculo-alertas-real.adapter";
import { AlertasDiarioJob } from "./infrastructure/jobs/alertas-diario.job";

/**
 * [RF022 / RF023 / RF026 / RF027 / RF028]: Módulo de alertas e parâmetros operacionais da UBS.
 * Instancia os casos de uso puros via useFactory, ligando-os aos adaptadores PG pelas portas.
 */
@Module({
  imports: [AcessoModule],
  controllers: [ParametrosAlertasController, AlertasController],
  providers: [
    ParametrosOperacionaisPgRepository,
    {
      provide: REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
      useExisting: ParametrosOperacionaisPgRepository,
    },
    AlertasEstoquePgRepository,
    {
      provide: REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      useExisting: AlertasEstoquePgRepository,
    },
    {
      provide: AvaliarAlertasUbsUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
      ) => new AvaliarAlertasUbsUseCase(parametrosRepo, alertasRepo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      ],
    },
    RecalculoAlertasRealAdapter,
    {
      provide: RECALCULO_ALERTAS_PORT,
      useExisting: RecalculoAlertasRealAdapter,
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
    {
      provide: ObterResumoAlertasUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
      ) => new ObterResumoAlertasUseCase(parametrosRepo, alertasRepo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      ],
    },
    {
      provide: ListarAlertasUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
      ) => new ListarAlertasUseCase(parametrosRepo, alertasRepo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      ],
    },
    {
      provide: ReavaliarAlertasUbsUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
        avaliarUseCase: AvaliarAlertasUbsUseCase,
      ) =>
        new ReavaliarAlertasUbsUseCase(
          parametrosRepo,
          alertasRepo,
          avaliarUseCase,
        ),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
        AvaliarAlertasUbsUseCase,
      ],
    },
    {
      provide: MarcarAlertaLidoUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
      ) => new MarcarAlertaLidoUseCase(parametrosRepo, alertasRepo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      ],
    },
    {
      provide: MarcarTodosAlertasLidosUseCase,
      useFactory: (
        parametrosRepo: RepositorioParametrosOperacionaisPort,
        alertasRepo: RepositorioAlertasEstoquePort,
      ) => new MarcarTodosAlertasLidosUseCase(parametrosRepo, alertasRepo),
      inject: [
        REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT,
        REPOSITORIO_ALERTAS_ESTOQUE_PORT,
      ],
    },
    {
      provide: ALERTAS_DIARIO_LOGGER_PORT,
      useFactory: (): AlertasDiarioLoggerPort => {
        const logger = new Logger(AlertasDiarioJob.name);
        return {
          log: (message: string) => logger.log(message),
          error: (message: string, trace?: string) =>
            logger.error(message, trace),
        };
      },
    },
    AlertasDiarioJob,
  ],
  exports: [RECALCULO_ALERTAS_PORT, AvaliarAlertasUbsUseCase],
})
export class AlertasModule {}
