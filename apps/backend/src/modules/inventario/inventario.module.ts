import { Logger, Module } from "@nestjs/common";
import { AlertasModule } from "../alertas/alertas.module";
import {
  RECALCULO_ALERTAS_PORT,
  type RecalculoAlertasPort,
} from "../alertas/domain/ports/recalculo-alertas.port";
import { InventarioCiclosController } from "./api/controllers/inventario-ciclos.controller";
import { InventarioContagemController } from "./api/controllers/inventario-contagem.controller";
import { InventarioHomologacaoController } from "./api/controllers/inventario-homologacao.controller";
import { CancelarCicloInventarioUseCase } from "./application/use-cases/cancelar-ciclo-inventario.use-case";
import { ConsultarAtaOficialUseCase } from "./application/use-cases/consultar-ata-oficial.use-case";
import { ConsultarCicloAtivoUseCase } from "./application/use-cases/consultar-ciclo-ativo.use-case";
import { ConsultarMapaDivergenciasUseCase } from "./application/use-cases/consultar-mapa-divergencias.use-case";
import { ExportarInventarioXlsxUseCase } from "./application/use-cases/exportar-inventario-xlsx.use-case";
import { HomologarInventarioUseCase } from "./application/use-cases/homologar-inventario.use-case";
import { IniciarCicloInventarioUseCase } from "./application/use-cases/iniciar-ciclo-inventario.use-case";
import { ListarHistoricoCiclosUseCase } from "./application/use-cases/listar-historico-ciclos.use-case";
import { SalvarContagemItemUseCase } from "./application/use-cases/salvar-contagem-item.use-case";
import { SalvarContagensLoteUseCase } from "./application/use-cases/salvar-contagens-lote.use-case";
import {
  GERADOR_PLANILHA_INVENTARIO_PORT,
  type GeradorPlanilhaInventarioPort,
} from "./domain/ports/gerador-planilha-inventario.port";
import {
  REPOSITORIO_INVENTARIO_CICLOS_PORT,
  type RepositorioInventarioCiclosPort,
} from "./domain/ports/inventario-ciclos.repository.port";
import {
  REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT,
  type RepositorioInventarioHomologacaoPort,
} from "./domain/ports/inventario-homologacao.repository.port";
import {
  REPOSITORIO_INVENTARIO_ITENS_PORT,
  type RepositorioInventarioItensPort,
} from "./domain/ports/inventario-itens.repository.port";
import { InventarioCiclosPgRepository } from "./infrastructure/adapters/inventario-ciclos-pg.repository";
import { InventarioHomologacaoPgRepository } from "./infrastructure/adapters/inventario-homologacao-pg.repository";
import { InventarioItensPgRepository } from "./infrastructure/adapters/inventario-itens-pg.repository";
import { ExcelJsGeradorPlanilhaInventarioService } from "./infrastructure/services/exceljs-gerador-planilha-inventario.service";

@Module({
  imports: [AlertasModule],
  controllers: [
    InventarioCiclosController,
    InventarioContagemController,
    InventarioHomologacaoController,
  ],
  providers: [
    InventarioCiclosPgRepository,
    {
      provide: REPOSITORIO_INVENTARIO_CICLOS_PORT,
      useExisting: InventarioCiclosPgRepository,
    },
    {
      provide: IniciarCicloInventarioUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new IniciarCicloInventarioUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: ConsultarCicloAtivoUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new ConsultarCicloAtivoUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: ListarHistoricoCiclosUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new ListarHistoricoCiclosUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: CancelarCicloInventarioUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new CancelarCicloInventarioUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    InventarioItensPgRepository,
    {
      provide: REPOSITORIO_INVENTARIO_ITENS_PORT,
      useExisting: InventarioItensPgRepository,
    },
    {
      provide: SalvarContagemItemUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new SalvarContagemItemUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
    {
      provide: SalvarContagensLoteUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new SalvarContagensLoteUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
    {
      provide: ConsultarMapaDivergenciasUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new ConsultarMapaDivergenciasUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
    InventarioHomologacaoPgRepository,
    ExcelJsGeradorPlanilhaInventarioService,
    {
      provide: GERADOR_PLANILHA_INVENTARIO_PORT,
      useExisting: ExcelJsGeradorPlanilhaInventarioService,
    },
    {
      provide: REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT,
      useExisting: InventarioHomologacaoPgRepository,
    },
    {
      provide: HomologarInventarioUseCase,
      useFactory: (
        repo: RepositorioInventarioHomologacaoPort,
        recalculoAlertas: RecalculoAlertasPort,
      ) =>
        new HomologarInventarioUseCase(
          repo,
          new Logger(HomologarInventarioUseCase.name),
          recalculoAlertas,
        ),
      inject: [REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT, RECALCULO_ALERTAS_PORT],
    },
    {
      provide: ConsultarAtaOficialUseCase,
      useFactory: (repo: RepositorioInventarioHomologacaoPort) =>
        new ConsultarAtaOficialUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT],
    },
    {
      provide: ExportarInventarioXlsxUseCase,
      useFactory: (
        repo: RepositorioInventarioHomologacaoPort,
        gerador: GeradorPlanilhaInventarioPort,
      ) => new ExportarInventarioXlsxUseCase(repo, gerador),
      inject: [
        REPOSITORIO_INVENTARIO_HOMOLOGACAO_PORT,
        GERADOR_PLANILHA_INVENTARIO_PORT,
      ],
    },
  ],
})
export class InventarioModule {}
