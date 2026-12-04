import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { TypeOrmModule } from "@nestjs/typeorm";
import { LoggerModule } from "nestjs-pino";
import * as path from "node:path";
import { extractClientIp } from "./app.setup";
import { isThrottlerEnabled, validateEnv } from "./config/env.validation";
import { buildLoggerModuleParams } from "./config/observability.config";
import { CommonModule } from "./common/common.module";
import { MaintenanceCleanupService } from "./common/maintenance/maintenance-cleanup.service";
import { HealthModule } from "./health/health.module";
import { AcessoModule } from "./modules/acesso/acesso.module";
import { AdministracaoModule } from "./modules/administracao/administracao.module";
import { RecebimentoModule } from "./modules/recebimento/recebimento.module";
import { DispensacaoModule } from "./modules/dispensacao/dispensacao.module";
import { AlertasModule } from "./modules/alertas/alertas.module";
import { EstoqueModule } from "./modules/estoque/estoque.module";
import { InventarioModule } from "./modules/inventario/inventario.module";
import { SessionAuthGuard } from "./common/guards/session-auth.guard";
import { MustChangePasswordGuard } from "./modules/acesso/api/guards/must-change-password.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { TenantScopeGuard } from "./common/guards/tenant-scope.guard";
import { TenantInterceptor } from "./common/tenant/tenant.interceptor";
import { TransactionInterceptor } from "./common/transaction/transaction.interceptor";
import { SessionHeaderInterceptor } from "./common/interceptors/session-header.interceptor";
import { PerfilEntity } from "./modules/acesso/infrastructure/persistence/entities/perfil.entity";
import { Session } from "./modules/acesso/infrastructure/persistence/entities/session.entity";
import { AuditLogEntity } from "./modules/acesso/infrastructure/persistence/entities/audit-log.entity";
import { User } from "./modules/administracao/infrastructure/persistence/entities/user.entity";
import { UserUnit } from "./modules/administracao/infrastructure/persistence/entities/UserUnit.entity";
import { MunicipioEntity } from "./modules/administracao/infrastructure/persistence/entities/municipio.entity";
import { UnidadeSaudeEntity } from "./modules/administracao/infrastructure/persistence/entities/unidade-saude.entity";
import { ProdutoEntity } from "./modules/recebimento/infrastructure/persistence/entities/produto.entity";
import { FabricanteEntity } from "./modules/recebimento/infrastructure/persistence/entities/fabricante.entity";
import { DocumentoEntradaEntity } from "./modules/recebimento/infrastructure/persistence/entities/documento-entrada.entity";
import { LoteEntity } from "./modules/recebimento/infrastructure/persistence/entities/lote.entity";
import { RecebimentoItemEntity } from "./modules/recebimento/infrastructure/persistence/entities/recebimento-item.entity";
import { MovimentacaoEstoqueEntity } from "./modules/recebimento/infrastructure/persistence/entities/movimentacao-estoque.entity";
import { PacienteEntity } from "./modules/dispensacao/infrastructure/persistence/entities/paciente.entity";
import { DispensacaoEntity } from "./modules/dispensacao/infrastructure/persistence/entities/dispensacao.entity";
import { DispensacaoItemEntity } from "./modules/dispensacao/infrastructure/persistence/entities/dispensacao-item.entity";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === "production",
      envFilePath: path.resolve(process.cwd(), "../../.env"),
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => buildLoggerModuleParams(config),
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ name: "default", ttl: 60_000, limit: 120 }],
      getTracker: (req) => extractClientIp(req),
      skipIf: () => !isThrottlerEnabled(),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get<string>("DB_HOST", "localhost"),
        port: parseInt(config.get<string>("DB_PORT", "5432"), 10),
        username: config.get<string>("DB_USER", "farmaubs_app"),
        password: config.get<string>("DB_PASSWORD", ""),
        database: config.get<string>("POSTGRES_DB", "farmaubs"),
        schema: config.get<string>("DB_SCHEMA", "public"),
        extra: {
          max: parseInt(config.get<string>("DB_POOL_MAX", "25"), 10),
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 5_000,
        },
        entities: [
          PerfilEntity,
          Session,
          AuditLogEntity,
          User,
          UserUnit,
          MunicipioEntity,
          UnidadeSaudeEntity,
          ProdutoEntity,
          FabricanteEntity,
          DocumentoEntradaEntity,
          LoteEntity,
          RecebimentoItemEntity,
          MovimentacaoEstoqueEntity,
          PacienteEntity,
          DispensacaoEntity,
          DispensacaoItemEntity,
        ],
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),

    CommonModule,
    HealthModule,
    AcessoModule,
    AdministracaoModule,
    RecebimentoModule,
    DispensacaoModule,
    EstoqueModule,
    InventarioModule,
    AlertasModule,
  ],
  providers: [
    MaintenanceCleanupService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: MustChangePasswordGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: TenantScopeGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransactionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: SessionHeaderInterceptor },
  ],
})
export class AppModule {}
